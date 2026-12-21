from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Annotated, Literal

import httpx
import jwt
from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Security
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.exceptions import HTTPException as HTTPError

from .clients import client, inventory, request, send_confirmation
from .db import Ticket, get_db, settings

app = FastAPI(title="Ticketon · Ticket Service")
LAYOUTS = {
    "jazz-72": (6, 12),
    "flight-36": (6, 6),
    "rail-24": (6, 4),
    "private-8": (4, 2),
}
app.mount(
    "/wallet",
    StaticFiles(directory=Path(__file__).parent / "web", html=True),
    name="wallet",
)
messages = {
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


def identity(auth=Security(HTTPBearer(auto_error=False))):
    if auth:
        try:
            claims = jwt.decode(
                auth.credentials,
                settings.jwt_secret_key,
                algorithms=["HS256"],
                options={"require": ["exp", "sub"]},
            )
            uid = int(claims["sub"])
            if (
                0 < uid <= 2147483647
                and claims.get("type", "access") == "access"
                and claims.get("token_type", "access") == "access"
            ):
                return uid, "Bearer " + auth.credentials
        except (jwt.InvalidTokenError, ValueError, TypeError):
            pass
    raise HTTPException(401, "INVALID_TOKEN")


@app.get("/health")
async def health(db: AsyncSession = Depends(get_db)):
    await db.execute(text("SELECT id FROM tickets LIMIT 1"))
    return {"status": "ok"}


Identifier = Annotated[int, Field(ge=1, le=2147483647)]


class Purchase(BaseModel):
    event_id: Identifier
    seat: str | None = Field(None, pattern=r"^[1-6]-([1-9]|1[0-2])$")


class Receipt(BaseModel):
    seat: str | None = None
    id: int
    user_id: int
    event_id: int
    status: Literal["confirmed", "cancelled"]
    price: Decimal
    idempotency_key: str | None
    created_at: datetime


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


def owned(uid):
    return select(Ticket).where(
        Ticket.user_id == uid, Ticket.status.in_(["confirmed", "cancelled"])
    )


async def find_ticket(db, uid, ticket_id):
    query = owned(uid).where(Ticket.id == ticket_id)
    ticket = await db.scalar(query)
    if ticket is None:
        raise HTTPException(404, "TICKET_NOT_FOUND")
    return ticket


async def replay(db, key, uid, event_id, seat):
    existing = await db.scalar(select(Ticket).where(Ticket.idempotency_key == key))
    if existing and (
        existing.user_id != uid
        or existing.event_id != event_id
        or existing.seat != seat
    ):
        raise HTTPException(409, "KEY_CONFLICT")
    if existing and existing.status not in ("confirmed", "cancelled"):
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
    await db.commit()


@app.get("/ui/event/{id}", include_in_schema=False)
async def event_info(
    id: Identifier,
    auth=Depends(identity),
    http: httpx.AsyncClient = Depends(client),
    db: AsyncSession = Depends(get_db),
):
    event = await request(
        http, "GET", f"{settings.event_service_url}/events/{id}", auth[1]
    )
    if seat_layout(event)[0]:
        taken = await db.scalars(
            select(Ticket.seat).where(
                Ticket.event_id == id,
                Ticket.status != "cancelled",
                Ticket.seat.is_not(None),
            )
        )
        event["blocked_seats"] = sorted(
            set(event.get("blocked_seats", [])).union(taken)
        )
    return event


@app.post("/tickets", response_model=Receipt, status_code=201)
async def purchase(
    body: Purchase,
    tasks: BackgroundTasks,
    auth=Depends(identity),
    key: str | None = Header(
        None, alias="Idempotency-Key", min_length=1, max_length=128, pattern=r"^\S+$"
    ),
    db: AsyncSession = Depends(get_db),
    http: httpx.AsyncClient = Depends(client),
):
    uid, token = auth
    eid = body.event_id
    if key and (existing := await replay(db, key, uid, eid, body.seat)):
        return existing
    user = await request(http, "GET", f"{settings.user_service_url}/users/{uid}", token)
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
    ticket = Ticket(
        seat=body.seat,
        user_id=uid,
        event_id=eid,
        price=price.quantize(Decimal(".01")),
        currency=event.get("currency"),
        event_title=event.get("title"),
        idempotency_key=key,
    )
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
    await change_inventory(db, http, token, ticket, -1)
    tasks.add_task(
        send_confirmation,
        user["email"],
        ticket.id,
        eid,
        ticket.price,
        event.get("currency", "TJS"),
        ticket.seat,
    )
    return ticket


@app.get("/tickets", response_model=list[Receipt])
async def listing(auth=Depends(identity), db: AsyncSession = Depends(get_db)):
    return (await db.scalars(owned(auth[0]).order_by(Ticket.id.desc()))).all()


@app.get("/tickets/{id}", response_model=Receipt)
async def details(
    id: Identifier, auth=Depends(identity), db: AsyncSession = Depends(get_db)
):
    return await find_ticket(db, auth[0], id)


@app.delete("/tickets/{id}", response_model=Receipt)
async def cancel(
    id: Identifier,
    auth=Depends(identity),
    db: AsyncSession = Depends(get_db),
    http: httpx.AsyncClient = Depends(client),
):
    ticket = await db.scalar(
        select(Ticket)
        .where(Ticket.user_id == auth[0], Ticket.id == id)
        .with_for_update()
    )
    if ticket is None:
        raise HTTPException(404, "TICKET_NOT_FOUND")
    if ticket.status not in ("confirmed", "cancelled"):
        raise HTTPException(409, "INVENTORY_PENDING")
    if ticket.status == "confirmed":
        await change_inventory(db, http, auth[1], ticket, 1)
    return ticket


@app.get("/tickets/admin/stats")
async def statistics(
    days: Literal["7", "30", "all"] = "all",
    auth=Depends(identity),
    http: httpx.AsyncClient = Depends(client),
    db: AsyncSession = Depends(get_db),
):
    user = await request(http, "GET", f"{settings.user_service_url}/users/me", auth[1])
    if user.get("id") != auth[0] or user.get("role") != "admin":
        raise HTTPException(403, "FORBIDDEN")
    query = select(
        Ticket.event_id,
        func.max(Ticket.event_title),
        Ticket.currency,
        Ticket.status,
        func.count(Ticket.id),
        func.sum(Ticket.price),
    ).where(Ticket.status.in_(["confirmed", "cancelled"]))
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
