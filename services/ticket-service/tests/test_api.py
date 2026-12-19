import json
import os
import time
from unittest.mock import AsyncMock

import httpx
import jwt
import pytest
import pytest_asyncio

os.environ.update(
    DATABASE_URL="sqlite+aiosqlite://", JWT_SECRET_KEY="test" * 10, SMTP_HOST=""
)
from app.db import Base, engine, settings  # noqa: E402
from app.main import app, client  # noqa: E402

pytestmark = pytest.mark.asyncio


def token(uid=1):
    return "Bearer " + jwt.encode(
        {"sub": str(uid), "exp": int(time.time()) + 300},
        settings.jwt_secret_key,
        algorithm="HS256",
    )


@pytest_asyncio.fixture
async def api():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    calls = []

    def mock(req):
        calls.append(req)
        path = req.url.path
        if path == "/users/1":
            return httpx.Response(200, json={"id": 1, "email": "test@example.com"})
        if path == "/events/2":
            raise httpx.ConnectError("offline")
        if path == "/events/3/tickets":
            return httpx.Response(409, json={"error": {"code": "EVENT_SOLD_OUT"}})
        if req.method == "PATCH":
            return httpx.Response(204)
        if path.startswith("/events/"):
            eid = int(path.split("/")[-1])
            return httpx.Response(
                200,
                json={"id": eid, "price": "45.10", "available_tickets": int(eid != 4)},
            )
        return httpx.Response(404, json={"error": {"code": "USER_NOT_FOUND"}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(mock)) as upstream:

        async def dependency():
            yield upstream

        app.dependency_overrides[client] = dependency
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
            headers={"Authorization": token(), "Idempotency-Key": "key"},
        ) as local:
            yield local, calls
    app.dependency_overrides.clear()
    await engine.dispose()


async def test_flow(api, monkeypatch):
    local, calls = api
    mail = AsyncMock()
    monkeypatch.setattr("app.main.send_confirmation", mail)
    first = await local.post("/tickets", json={"event_id": 1})
    assert first.status_code == 201
    assert first.json()["price"] == "45.10"
    assert first.json() == (await local.post("/tickets", json={"event_id": 1})).json()
    mail.assert_awaited_once()
    assert (await local.post("/tickets", json={"event_id": 4})).status_code == 409
    assert (await local.get("/tickets")).json() == [first.json()]
    assert (await local.get("/tickets/1")).json() == first.json()
    for _ in range(2):
        assert (await local.delete("/tickets/1")).json()["status"] == "cancelled"
    assert [json.loads(r.content)["delta"] for r in calls if r.method == "PATCH"] == [
        -1,
        1,
    ]
    local.headers["Authorization"] = token(2)
    assert (await local.get("/tickets")).json() == []
    assert (await local.delete("/tickets/1")).status_code == 404
    assert (await local.get("/tickets/1")).status_code == 404


@pytest.mark.parametrize("eid,status", [(2, 503), (3, 409), (4, 409), (0, 422)])
async def test_failure(api, eid, status):
    local, calls = api
    r = await local.post("/tickets", json={"event_id": eid})
    assert r.status_code == r.json()["error"]["status"] == status
    assert (await local.get("/tickets")).json() == []
    if eid == 2:
        assert len(calls) == 4


async def test_auth(api):
    local, calls = api
    local.headers["Authorization"] = token(3)
    assert (await local.post("/tickets", json={"event_id": 1})).status_code == 404
    local.headers.clear()
    assert (await local.get("/tickets")).status_code == 401
    assert len(calls) == 1
