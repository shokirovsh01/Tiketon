"""Local classroom demo. Never included in the production image."""

import os
import secrets
import time
from contextlib import asynccontextmanager

import httpx
import jwt
import uvicorn
from fastapi.responses import HTMLResponse, RedirectResponse

os.environ.update(
    DATABASE_URL="sqlite+aiosqlite://",
    JWT_SECRET_KEY=secrets.token_hex(32),
    SMTP_HOST="",
    USER_SERVICE_URL="http://demo.invalid",
    EVENT_SERVICE_URL="http://demo.invalid",
)
from app.db import Base, engine, settings  # noqa: E402
from app.main import app, client  # noqa: E402

event = dict(
    id=10,
    title="Джазовые ночи",
    venue_name="Кохи Навруз",
    city="Душанбе",
    date_time="2027-08-15T19:00:00+05:00",
    price="45.00",
    currency="TJS",
    seat_layout="jazz-72",
    blocked_seats=[
        "1-2",
        "1-3",
        "1-9",
        "2-5",
        "2-6",
        "2-10",
        "3-3",
        "3-11",
        "4-1",
        "4-7",
        "4-8",
        "5-4",
        "6-9",
        "6-10",
    ],
    available_tickets=58,
)


events = {
    10: event,
    13: dict(
        id=13,
        title="Душанбе → Дубай",
        city="Душанбе",
        venue_name="Частный рейс · Бизнес-джет",
        date_time="2027-08-16T16:30:00+05:00",
        price="12500.00",
        currency="TJS",
        seat_layout="private-8",
        blocked_seats=["2-2"],
        available_tickets=7,
    ),
    11: dict(
        id=11,
        title="Душанбе → Дубай",
        city="Душанбе",
        venue_name="Рейс TK 204 · Эконом",
        date_time="2027-08-16T09:40:00+05:00",
        price="1850.00",
        currency="TJS",
        seat_layout="flight-36",
        blocked_seats=["1-2", "2-5", "3-1", "3-2", "4-4", "6-3"],
        available_tickets=30,
    ),
    12: dict(
        id=12,
        title="Душанбе → Ташкент",
        city="Душанбе",
        venue_name="Поезд 302 · Вагон 04",
        date_time="2027-08-17T14:20:00+05:00",
        price="320.00",
        currency="TJS",
        seat_layout="rail-24",
        blocked_seats=["1-3", "2-1", "4-4", "6-2"],
        available_tickets=20,
    ),
}
capacities = {key: item["available_tickets"] for key, item in events.items()}


def mock(req):
    if req.url.path == "/users/1":
        return httpx.Response(200, json={"id": 1, "email": "demo@example.com"})
    parts = req.url.path.split("/")
    if (
        len(parts) < 3
        or parts[1] != "events"
        or not parts[2].isdigit()
        or int(parts[2]) not in events
    ):
        return httpx.Response(404, json={"error": {"code": "EVENT_NOT_FOUND"}})
    eid = int(parts[2])
    item = events[eid]
    if req.url.path == f"/events/{eid}":
        return httpx.Response(200, json=item)
    if req.url.path == f"/events/{eid}/tickets" and req.method == "PATCH":
        import json

        count = item["available_tickets"] + json.loads(req.content)["delta"]
        if not 0 <= count <= capacities[eid]:
            return httpx.Response(409, json={"error": {"code": "EVENT_SOLD_OUT"}})
        item["available_tickets"] = count
        return httpx.Response(204)
    return httpx.Response(404, json={"error": {"code": "EVENT_NOT_FOUND"}})


async def upstream():
    async with httpx.AsyncClient(transport=httpx.MockTransport(mock)) as h:
        yield h


@asynccontextmanager
async def lifespan(_):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


@app.get("/", include_in_schema=False)
@app.get("/login/", include_in_schema=False)
async def start():
    token = jwt.encode(
        {"sub": "1", "exp": int(time.time()) + 3600, "type": "access"},
        settings.jwt_secret_key,
        algorithm="HS256",
    )
    return HTMLResponse(
        f"""<script>sessionStorage.access_token='{token}';sessionStorage.training='1';location.replace('/wallet/?event_id=10')</script>""",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/events/", include_in_schema=False)
async def catalog():
    return RedirectResponse("/wallet/?event_id=10")


if __name__ == "__main__":
    app.router.lifespan_context = lifespan
    app.dependency_overrides[client] = upstream
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("TICKET_DEMO_PORT", "18003")))
