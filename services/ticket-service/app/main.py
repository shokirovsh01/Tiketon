import asyncio
import hmac
import time
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Literal

import httpx
from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.exceptions import HTTPException as HTTPError

from .access import Identifier, find_ticket, identity, owned, pass_code, require_admin
from .alerts import lifespan
from .calendar_file import calendar_file
from .clients import client, inventory, mail_mode, request, send_confirmation
from .db import AdminAction, Alert, Promo, Ticket, get_db, settings
from .delivery import claim, delivery_status, finish_attempt
from .document import ticket_pdf
from .gifts import router as gifts
from .passes import router as passes
from .reports import router as reports

app = FastAPI(lifespan=lifespan, title="Ticketon · Ticket Service")
app.include_router(gifts)
app.include_router(reports)
app.include_router(passes)
LAYOUTS = {
    "jazz-72": (6, 12),
    "flight-36": (6, 6),
    "rail-24": (6, 4),
    "private-8": (4, 2),
    "cinema-48": (6, 8),
    "bus-24": (6, 4),
    "park-24": (4, 6),
    "ocean-24": (4, 6),
    "opera-60": (6, 10),
}
app.mount(
    "/wallet",
    StaticFiles(directory=Path(__file__).parent / "web", html=True),
    name="wallet",
)
messages = {
    "ACCOUNT_BLOCKED": "Аккаунт заблокирован. Свяжитесь с администратором.",
    "GIFT_INVALID": "Эта ссылка недействительна, истекла или уже использована.",
    "GIFT_SELF": "Эту ссылку нужно открыть из аккаунта получателя.",
    "WALLET_DISABLED": "Для этого кошелька пока не настроена подпись билетов.",
    "BAD_PROMO": "Промокод недействителен.",
    "ALERT_INVALID": "Подписка недоступна для этого события.",
    "MAIL_DISABLED": "Отправка писем не настроена. Скачайте PDF.",
    "MAIL_LIMIT": "Повторите отправку позже. Билет доступен в PDF.",
    "HOLD_EXPIRED": "Бронь истекла. Выберите место заново.",
    "INVALID_PASS": "QR-код недействителен или билет отменён.",
    "ALREADY_USED": "Этот билет уже использован.",
    "INVALID_TOKEN": "Войдите с действующим токеном",
    "INVALID_REQUEST": "Проверьте параметры запроса",
    "TICKET_NOT_FOUND": "Билет не найден",
    "EVENT_SOLD_OUT": "Свободных мест нет",
    "SEAT_TAKEN": "Это место уже занято. Выберите другое.",
    "INVALID_SEAT": "Проверьте выбранное место.",
    "KEY_CONFLICT": "Ключ уже использован для другой покупки",
    "INVENTORY_UNREACHABLE": "Нет связи с сервисом мероприятий. Попробуйте ещё раз.",
    "FORBIDDEN": "Недостаточно прав для операции.",
    "INVENTORY_PENDING": "Проверяем изменение мест. Не оформляйте новый билет до уточнения статуса.",
    "SERVICE_UNAVAILABLE": "Сервис временно недоступен",
    "INVALID_SERVICE_RESPONSE": "Сервис вернул некорректные данные",
    "USER_NOT_FOUND": "Пользователь не найден",
    "EVENT_NOT_FOUND": "Мероприятие не найдено",
}


def error(status, code):
    return JSONResponse(
        {
            "error": {
                "code": code,
                "message": messages.get(code, "Не удалось выполнить запрос"),
                "status": status,
            }
        },
        status_code=status,
    )


@app.exception_handler(HTTPError)
async def http_error(_, exc):
    return error(exc.status_code, exc.detail)


@app.exception_handler(RequestValidationError)
async def invalid(_, exc):
    return error(422, "INVALID_REQUEST")


@app.exception_handler(SQLAlchemyError)
async def unavailable(_, exc):
    return error(503, "SERVICE_UNAVAILABLE")


@app.get("/health")
async def health(db: AsyncSession = Depends(get_db)):
    await db.execute(text("SELECT id FROM tickets LIMIT 1"))
    return {"status": "ok"}


Language = Literal["ru", "tg", "en"]


class Purchase(BaseModel):
    promo: str = Field("", max_length=24)
    lang: Language = "ru"
    event_id: Identifier
    seat: str | None = Field(None, pattern=r"^[1-6]-([1-9]|1[0-2])$")


class Receipt(BaseModel):
    seat: str | None = None
    id: int
    user_id: int
    event_id: int
    status: Literal["confirmed", "cancelled", "used"]
    price: Decimal
    idempotency_key: str | None
    created_at: datetime


HOLD_TIME = timedelta(minutes=10)


class Reservation(BaseModel):
    id: int
    status: Literal["held"]
    seconds: int
    price: Decimal


def remaining(ticket):
    start = ticket.created_at.replace(tzinfo=timezone.utc)
    return (start + HOLD_TIME - datetime.now(timezone.utc)).total_seconds()


def reservation(ticket):
    return Reservation(id=ticket.id, status="held", seconds=max(0, int(remaining(ticket))),
                       price=ticket.price)


def seat_layout(event):
    layout = event.get("seat_layout")
    if layout is None:
        return 0, 0
    if not isinstance(layout, str) or layout not in LAYOUTS:
        raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
    rows, width = LAYOUTS[layout]
    blocked = event.get("blocked_seats", [])
    valid = {f"{r}-{n}" for r in range(1, rows + 1) for n in range(1, width + 1)}
    if not isinstance(blocked, list) or any(
        not isinstance(code, str) or code not in valid for code in blocked
    ):
        raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
    return rows, width


async def replay(db, key, uid, event_id, seat):
    existing = await db.scalar(select(Ticket).where(Ticket.idempotency_key == key))
    if existing and (
        existing.user_id != uid
        or existing.event_id != event_id
        or existing.seat != seat
    ):
        raise HTTPException(409, "KEY_CONFLICT")
    if existing and existing.status == "held":
        return reservation(existing)
    if existing and existing.status not in ("confirmed", "cancelled", "used"):
        raise HTTPException(409, "INVENTORY_PENDING")
    return existing


async def change_inventory(db, http, token, ticket, delta):
    # Record the intent durably before sending PATCH. If the process dies or
    # the response is lost, a retry cannot silently change inventory twice.
    ticket.status = "reserving" if delta < 0 else "returning"
    await db.commit()
    operation = f"ticket-{ticket.id}-{ticket.status}"
    try:
        await inventory(http, ticket.event_id, token, delta, operation)
    except HTTPException as exc:
        if exc.status_code >= 500 and exc.detail != "INVENTORY_UNREACHABLE":
            raise HTTPException(503, "INVENTORY_PENDING") from exc
        if delta < 0:
            await db.delete(ticket)
        else:
            ticket.status = "confirmed"
        await db.commit()
        raise
    ticket.status = "confirmed" if delta < 0 else "cancelled"
    if delta < 0 or not await db.scalar(select(Ticket.id).where(
            Ticket.user_id==ticket.user_id, Ticket.event_id==ticket.event_id,
            Ticket.status=="confirmed", Ticket.id!=ticket.id)):
        await db.execute(delete(Alert).where(
            Alert.user_id==ticket.user_id, Alert.event_id==ticket.event_id,
            Alert.kind==("wait" if delta < 0 else "reminder")))
    await db.commit()


@app.get("/ui/event/{id}", include_in_schema=False)
async def event_info(
    id: Identifier,
    auth=Depends(identity),
    http: httpx.AsyncClient = Depends(client),
    db: AsyncSession = Depends(get_db),
):
    event = await request(
        http, "GET", f"{settings.event_service_url}/events/{id}", auth.token
    )
    if seat_layout(event)[0]:
        # The buyer can reopen a held seat after refreshing the page.
        own = await db.scalars(select(Ticket).where(
            Ticket.event_id == id, Ticket.user_id == auth.uid, Ticket.status == "held",
            Ticket.created_at > datetime.now(timezone.utc) - HOLD_TIME,
        ))
        event["my_holds"] = {t.seat: t.idempotency_key for t in own}
        taken = await db.scalars(
            select(Ticket.seat).where(
                Ticket.event_id == id,
                (Ticket.status != "held") | (Ticket.created_at > datetime.now(timezone.utc) - HOLD_TIME),
                Ticket.status != "cancelled",
                Ticket.seat.is_not(None),
            )
        )
        event["blocked_seats"] = sorted(
            set(event.get("blocked_seats", [])).union(taken)
        )
    return event


@app.post("/tickets", response_model=Receipt | Reservation, status_code=201)
async def purchase(
    body: Purchase,
    tasks: BackgroundTasks,
    hold: bool = False,
    auth=Depends(identity),
    key: str | None = Header(
        None, alias="Idempotency-Key", min_length=1, max_length=128, pattern=r"^\S+$"
    ),
    db: AsyncSession = Depends(get_db),
    http: httpx.AsyncClient = Depends(client),
):
    uid, token = auth.uid, auth.token
    eid = body.event_id
    if hold and (not body.seat or not key):
        raise HTTPException(422, "INVALID_REQUEST")
    if body.seat:
        await db.execute(delete(Ticket).where(
            Ticket.event_id == eid, Ticket.seat == body.seat, Ticket.status == "held",
            Ticket.created_at <= datetime.now(timezone.utc) - HOLD_TIME,
        ))
    if key and (existing := await replay(db, key, uid, eid, body.seat)):
        return existing
    user = auth.profile
    event = await request(
        http, "GET", f"{settings.event_service_url}/events/{eid}", token
    )
    try:
        price = Decimal(str(event["price"]))
        if (
            user["id"] != uid
            or (
                "currency" in event
                and (
                    not isinstance(event["currency"], str)
                    or len(event["currency"]) != 3
                )
            )
            or (
                "title" in event
                and (not isinstance(event["title"], str) or len(event["title"]) > 300)
            )
            or not isinstance(user["email"], str)
            or event["id"] != eid
            or not price.is_finite()
            or not 0 <= price < 100000000
            or price != price.quantize(Decimal(".01"))
            or type(event["available_tickets"]) is not int
        ):
            raise ValueError
    except (KeyError, ValueError, InvalidOperation):
        raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
    rows, width = seat_layout(event)
    if bool(width) != bool(body.seat):
        raise HTTPException(422, "INVALID_SEAT")
    if body.seat:
        row, number = map(int, body.seat.split("-"))
        if row > rows or number > width:
            raise HTTPException(422, "INVALID_SEAT")
    if body.seat and body.seat in event.get("blocked_seats", []):
        raise HTTPException(409, "SEAT_TAKEN")
    if event["available_tickets"] <= 0:
        if key and (existing := await replay(db, key, uid, eid, body.seat)):
            return existing
        raise HTTPException(409, "EVENT_SOLD_OUT")
    price = await discounted(db, uid, body.promo, price)
    ticket = Ticket(
        seat=body.seat,
        user_id=uid,
        event_id=eid,
        price=price.quantize(Decimal(".01")),
        currency=event.get("currency"),
        event_title=event.get("title"),
        idempotency_key=key,
    )
    if hold:
        ticket.status = "held"
        ticket.created_at = datetime.now(timezone.utc)
    db.add(ticket)
    # Acquire the unique key before making any change in Event Service.
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        if key and (existing := await replay(db, key, uid, eid, body.seat)):
            return existing
        if body.seat and await db.scalar(
            select(Ticket.id).where(
                Ticket.event_id == eid,
                Ticket.seat == body.seat,
                Ticket.status != "cancelled",
            )
        ):
            raise HTTPException(409, "SEAT_TAKEN")
        raise
    if hold:
        await db.commit()
        return reservation(ticket)
    return await complete(db, http, token, ticket, user, tasks, body.lang)


async def complete(db, http, token, ticket, user, tasks, lang):
    await change_inventory(db, http, token, ticket, -1)
    if mail_mode() != "disabled":
        # Meet the purchase contract even if email submission is unavailable.
        await queue_confirmation(db, http, ticket, user["email"], token, lang, tasks, automatic=True)
    return ticket


async def queue_confirmation(db, http, ticket, email, token, lang, tasks, automatic=False):
    attempt_id = await claim(db, ticket)
    if attempt_id is None:
        if automatic:
            return
        raise HTTPException(429, "MAIL_LIMIT")
    info, calendar = await event_summary(http, ticket, token, include_calendar=True, lang=lang)
    tasks.add_task(deliver, db.bind, attempt_id, ticket, email, info, lang, calendar)


async def deliver(bind, attempt_id, ticket, email, info, lang, calendar):
    # A background task must not reuse the request's database session or client.
    async with AsyncSession(bind) as db:
        state = await db.scalar(select(Ticket.status).where(Ticket.id == ticket.id, Ticket.user_id == ticket.user_id))
    result = "cancelled"
    if state == "confirmed":
        result = await send_confirmation(
            email, ticket.id, ticket.event_id, ticket.price, ticket.currency or "TJS",
            ticket.seat, document=(ticket, pass_code(ticket), lang, info), calendar=calendar,
        )
    await finish_attempt(bind, attempt_id, result)


@app.get("/tickets/{id}/email")
async def email_status(id: Identifier, auth=Depends(identity), db: AsyncSession = Depends(get_db)):
    ticket = await find_ticket(db, auth.uid, id)
    if ticket.status != "confirmed":
        raise HTTPException(409, "INVALID_PASS")
    return JSONResponse(await delivery_status(db, ticket), headers={"Cache-Control": "no-store"})


@app.post("/tickets/{id}/email", status_code=202)
async def resend(id: Identifier, tasks: BackgroundTasks, lang: Language = "ru",
                 auth=Depends(identity), db: AsyncSession = Depends(get_db),
                 http: httpx.AsyncClient = Depends(client)):
    uid, token = auth.uid, auth.token
    ticket = await find_ticket(db, uid, id)
    if ticket.status != "confirmed":
        raise HTTPException(409, "INVALID_PASS")
    if mail_mode() == "disabled":
        raise HTTPException(503, "MAIL_DISABLED")
    # Recipients can only come from User Service. Never forward to a form address.
    user = auth.profile
    if user.get("id") != uid or not isinstance(user.get("email"), str):
        raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
    await queue_confirmation(db, http, ticket, user["email"], token, lang, tasks)
    return {"state": "sending", "retry_after": 60}


@app.post("/tickets/{id}/demo-pay", response_model=Receipt)
async def pay(id: Identifier, tasks: BackgroundTasks, lang: Language = "ru", auth=Depends(identity),
              key: str = Header(alias="Idempotency-Key"),
              db: AsyncSession = Depends(get_db), http: httpx.AsyncClient = Depends(client)):
    uid, token = auth.uid, auth.token
    user = auth.profile
    if user.get("id") != uid or not isinstance(user.get("email"), str):
        raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
    ticket = await db.scalar(select(Ticket).where(
        Ticket.id == id, Ticket.user_id == uid, Ticket.idempotency_key == key
    ).with_for_update())
    if ticket and ticket.status in ("confirmed", "used"):
        return ticket
    if ticket and ticket.status == "reserving":
        raise HTTPException(409, "INVENTORY_PENDING")
    if not ticket or ticket.status != "held" or remaining(ticket) <= 0:
        raise HTTPException(409, "HOLD_EXPIRED")
    ticket.created_at = datetime.now(timezone.utc)
    return await complete(db, http, token, ticket, user, tasks, lang)


@app.delete("/tickets/{id}/hold")
async def release(id: Identifier, auth=Depends(identity), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(Ticket).where(
        Ticket.id == id, Ticket.user_id == auth.uid, Ticket.status == "held"
    ))
    await db.commit()
    return {"status": "released"}


@app.get("/tickets/{id}/qr")
async def qr(id: Identifier, auth=Depends(identity), db: AsyncSession = Depends(get_db)):
    ticket = await find_ticket(db, auth.uid, id)
    if ticket.status != "confirmed":
        raise HTTPException(409, "INVALID_PASS")
    return JSONResponse({"code": pass_code(ticket)}, headers={"Cache-Control": "no-store"})


class Scan(BaseModel):
    code: str = Field(pattern=r"^TK1\.[1-9][0-9]{0,9}\.[a-f0-9]{64}$")


@app.post("/tickets/admin/check-in")
async def check_in(body: Scan, auth=Depends(identity), db: AsyncSession = Depends(get_db),
                   http: httpx.AsyncClient = Depends(client)):
    require_admin(auth)
    tid = int(body.code.split(".")[1])
    if tid > 2147483647:
        raise HTTPException(400, "INVALID_PASS")
    ticket = await db.scalar(select(Ticket).where(Ticket.id == tid).with_for_update())
    if not ticket or not hmac.compare_digest(pass_code(ticket), body.code):
        raise HTTPException(400, "INVALID_PASS")
    if ticket.status == "used":
        raise HTTPException(409, "ALREADY_USED")
    if ticket.status != "confirmed":
        raise HTTPException(409, "INVALID_PASS")
    db.add(AdminAction(actor=str(auth.uid), action="ticket.checkin", target=str(tid)))
    ticket.status = "used"
    await db.commit()
    return {"id": tid, "title": ticket.event_title, "seat": ticket.seat, "status": "used"}


@app.get("/tickets", response_model=list[Receipt])
async def listing(auth=Depends(identity), db: AsyncSession = Depends(get_db)):
    return (await db.scalars(owned(auth.uid).order_by(Ticket.id.desc()))).all()


@app.get("/tickets/{id}", response_model=Receipt)
async def details(
    id: Identifier, auth=Depends(identity), db: AsyncSession = Depends(get_db)
):
    return await find_ticket(db, auth.uid, id)


@app.delete("/tickets/{id}", response_model=Receipt)
async def cancel(
    id: Identifier,
    auth=Depends(identity),
    db: AsyncSession = Depends(get_db),
    http: httpx.AsyncClient = Depends(client),
):
    ticket = await db.scalar(
        select(Ticket)
        .where(Ticket.user_id == auth.uid, Ticket.id == id)
        .with_for_update()
    )
    if ticket is None:
        raise HTTPException(404, "TICKET_NOT_FOUND")
    if ticket.status == "used":
        raise HTTPException(409, "ALREADY_USED")
    if ticket.status not in ("confirmed", "cancelled"):
        raise HTTPException(409, "INVENTORY_PENDING")
    if ticket.status == "confirmed":
        await change_inventory(db, http, auth.token, ticket, 1)
    return ticket


@app.get("/tickets/admin/stats")
async def statistics(
    days: Literal["7", "30", "all"] = "all",
    auth=Depends(identity),
    http: httpx.AsyncClient = Depends(client),
    db: AsyncSession = Depends(get_db),
):
    require_admin(auth)
    query = select(
        Ticket.event_id,
        func.max(Ticket.event_title),
        Ticket.currency,
        Ticket.status,
        func.count(Ticket.id),
        func.sum(Ticket.price),
    ).where(Ticket.status.in_(["confirmed", "cancelled", "used"]))
    if days != "all":
        query = query.where(
            Ticket.created_at >= datetime.now(timezone.utc) - timedelta(days=int(days))
        )
    rows = await db.execute(
        query.group_by(Ticket.event_id, Ticket.currency, Ticket.status).order_by(
            Ticket.event_id
        )
    )
    return JSONResponse(
        {
            "rows": [
                dict(
                    event_id=eid,
                    title=title,
                    currency=currency,
                    status=status,
                    count=count,
                    amount=str(amount),
                )
                for eid, title, currency, status, count, amount in rows
            ]
        },
        headers={"Cache-Control": "private, no-store"},
    )

ACTIVITIES = {
    "park-24": {
        "ru": ["Колесо обозрения", "Карусель", "Горки", "Башня"],
        "en": ["Ferris wheel", "Carousel", "Coaster", "Drop tower"],
        "tg": ["Чархи фалак", "Карусел", "Теппаҳо", "Бурҷ"],
    },
    "ocean-24": {
        "ru": ["Тоннель", "Риф", "Медузы", "Акулы"],
        "en": ["Tunnel", "Coral reef", "Jellies", "Sharks"],
        "tg": ["Нақб", "Сангоб", "Медузаҳо", "Наҳангҳо"],
    },
}


def activity(event, ticket, lang):
    options = ACTIVITIES.get(event.get("seat_layout"))
    if not options or not ticket.seat:
        return ""
    row = int(ticket.seat.split("-")[0])
    return options[lang][row - 1] if 1 <= row <= 4 else ""


async def event_summary(http, ticket, token, include_calendar=False, lang="ru"):
    try:
        event = await request(http, "GET", f"{settings.event_service_url}/events/{ticket.event_id}", token)
        start = datetime.fromisoformat(event["date_time"]).astimezone(timezone(timedelta(hours=5)))
        name = activity(event, ticket, lang)
        if name:
            event = {**event, "title": f"{event.get('title', '')} · {name}"}
        summary = "   ·   ".join(filter(None, (
            start.strftime("%d.%m.%Y   %H:%M UTC+5"), name, str(event.get("venue_name") or ""),
        )))
        return (summary, calendar_file(event)) if include_calendar else summary
    except (HTTPException, TypeError, ValueError, KeyError, OverflowError):
        # A venue outage must not prevent access to a paid ticket.
        return ("", None) if include_calendar else ""


@app.get("/tickets/{id}/pdf")
async def download_pdf(http: httpx.AsyncClient = Depends(client), *, id: Identifier, lang: Language = "ru", auth=Depends(identity),
                       db: AsyncSession = Depends(get_db)):
    ticket = await find_ticket(db, auth.uid, id)
    if ticket.status != "confirmed":
        raise HTTPException(409, "INVALID_PASS")
    info = await event_summary(http, ticket, auth.token, lang=lang)
    data = await asyncio.to_thread(ticket_pdf, ticket, pass_code(ticket), lang, info)
    return Response(data, media_type="application/pdf", headers={
        "Cache-Control": "private, no-store",
        "Content-Disposition": f'attachment; filename="ticketon-{id}.pdf"',
    })


@app.get("/tickets/admin/health")
async def services(auth=Depends(identity), db: AsyncSession = Depends(get_db),
                   http: httpx.AsyncClient = Depends(client)):
    require_admin(auth)

    async def probe(name, url=None):
        start = time.monotonic()
        try:
            async with asyncio.timeout(3):
                if url:
                    response = await http.get(url.rstrip("/") + "/health", timeout=2)
                    ok = response.is_success and response.json() == {"status": "ok"}
                else:
                    ok = (await health(db))["status"] == "ok"
        except (httpx.HTTPError, ValueError, SQLAlchemyError, TimeoutError, HTTPException):
            ok = False
        return {"service": name, "ok": ok, "ms": round((time.monotonic() - start) * 1000)}

    data = await asyncio.gather(probe("user", settings.user_service_url),
                                probe("event", settings.event_service_url), probe("ticket"))
    mode = mail_mode()
    return JSONResponse({"services": data, "smtp": mode != "disabled", "smtp_mode": mode},
                        headers={"Cache-Control": "no-store"})


async def points(db, uid):
    return 10 * await db.scalar(select(func.count(Ticket.id)).where(
        Ticket.user_id == uid, Ticket.status == "used"))


async def discounted(db, uid, code, price):
    discount = min(10, (await points(db, uid)) // 10)
    if code.strip():
        promo = await db.get(Promo, code.strip().upper())
        if not promo or not promo.percent:
            raise HTTPException(422, "BAD_PROMO")
        discount = max(discount, promo.percent)
    return (price * (100-discount)/100).quantize(Decimal(".01"))


class Offer(BaseModel):
    code: str = Field(pattern=r"^[A-Za-z0-9_-]{3,24}$")
    percent: int = Field(ge=0, le=90)


@app.post("/tickets/admin/promos")
async def offer(body: Offer, auth=Depends(identity), db: AsyncSession = Depends(get_db),
                http: httpx.AsyncClient = Depends(client)):
    require_admin(auth)
    await db.merge(Promo(code=body.code.upper(), percent=body.percent))
    db.add(AdminAction(actor=str(auth.uid), action="promo.set", target=f"{body.code.upper()} · {body.percent}%"))
    await db.commit()
    return body


@app.get("/tickets/admin/promos")
async def offers(auth=Depends(identity), db: AsyncSession = Depends(get_db),
                 http: httpx.AsyncClient = Depends(client)):
    require_admin(auth)
    return (await db.scalars(select(Promo).order_by(Promo.code))).all()


@app.get("/tickets/me/travel")
async def travel(auth=Depends(identity), db: AsyncSession = Depends(get_db)):
    uid = auth.uid
    trips = (await db.scalars(select(Ticket).where(
        Ticket.user_id == uid, Ticket.status == "used").order_by(Ticket.id.desc()))).all()
    alerts = await db.scalars(select(Alert).where(Alert.user_id == uid))
    return {"points":len(trips)*10, "discount":min(10,len(trips)),
            "trips":[{"event":t.event_id,"title":t.event_title} for t in trips],
            "alerts":[{"event":a.event_id,"kind":a.kind} for a in alerts]}


@app.get("/tickets/{id}/calendar")
async def calendar(id: Identifier, lang: Language = "ru", auth=Depends(identity), db: AsyncSession = Depends(get_db),
                   http: httpx.AsyncClient = Depends(client)):
    t = await find_ticket(db, auth.uid, id)
    if t.status != "confirmed":
        raise HTTPException(409, "INVALID_PASS")
    e = await request(http, "GET", f"{settings.event_service_url}/events/{t.event_id}", auth.token)
    try:
        if name := activity(e, t, lang):
            e = {**e, "title": f"{e.get('title', '')} · {name}"}
        content = calendar_file(e)
    except (ValueError, KeyError, TypeError):
        raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
    return Response(content, media_type="text/calendar", headers={
        "Content-Disposition":'attachment; filename="ticketon.ics"', "Cache-Control":"no-store"})


class Subscription(BaseModel):
    event: Identifier
    kind: Literal["wait", "reminder"]
    enabled: bool = True
    lang: Language = "ru"


@app.post("/tickets/me/alerts")
async def subscribe(body: Subscription, auth=Depends(identity), db: AsyncSession = Depends(get_db),
                    http: httpx.AsyncClient = Depends(client)):
    uid, token = auth.uid, auth.token
    key = (uid, body.event, body.kind)
    old = await db.get(Alert, key)
    if not body.enabled:
        if old:
            await db.delete(old)
            await db.commit()
        return {"enabled":False}
    if old:
        return {"enabled":True}
    if mail_mode()=="disabled":
        raise HTTPException(503, "MAIL_DISABLED")
    user = auth.profile
    if user.get("id") != uid or not user.get("email"):
        raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
    event = await request(http, "GET", f"{settings.event_service_url}/events/{body.event}", token)
    now = datetime.now(timezone.utc)
    start = datetime.fromisoformat(event["date_time"])
    if start <= now:
        raise HTTPException(409, "ALERT_INVALID")
    if body.kind == "reminder":
        if not await db.scalar(select(Ticket.id).where(Ticket.user_id == uid,
                Ticket.event_id == body.event, Ticket.status == "confirmed")):
            raise HTTPException(409, "ALERT_INVALID")
        due = max(now,start-timedelta(days=1))
    else:
        if event["available_tickets"]:
            raise HTTPException(409, "ALERT_INVALID")
        due = now
    db.add(Alert(user_id=uid,event_id=body.event,kind=body.kind,
                 email=user["email"],lang=body.lang,due=due))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
    return {"enabled":True}


@app.post("/tickets/me/quote")
async def quote(body: Purchase, auth=Depends(identity), db: AsyncSession = Depends(get_db),
                http: httpx.AsyncClient = Depends(client)):
    event = await request(http, "GET", f"{settings.event_service_url}/events/{body.event_id}",auth.token)
    return {"price":str(await discounted(db,auth.uid,body.promo,Decimal(str(event["price"]))))}
