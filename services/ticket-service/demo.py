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
    title="Джаз под открытым небом",
    venue_name="Кохи Навруз",
    city="Душанбе",
    date_time="2027-08-15T19:00:00+05:00",
    price="45.00",
    currency="TJS",
    available_tickets=10,
)


def mock(req):
    if req.url.path == "/users/1":
        return httpx.Response(200, json={"id": 1, "email": "demo@example.com"})
    if req.url.path == "/events/10":
        return httpx.Response(200, json=event)
    if req.url.path == "/events/10/tickets" and req.method == "PATCH":
        import json

        count = event["available_tickets"] + json.loads(req.content)["delta"]
        if not 0 <= count <= 10:
            return httpx.Response(409, json={"error": {"code": "EVENT_SOLD_OUT"}})
        event["available_tickets"] = count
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
    uvicorn.run(app, host="127.0.0.1", port=18003)
