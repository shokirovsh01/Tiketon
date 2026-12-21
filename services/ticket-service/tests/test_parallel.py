import asyncio
import os
import time

import httpx
import jwt
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.db import get_db, settings
from app.main import app, client


@pytest.mark.asyncio
@pytest.mark.skipif(
    not os.getenv("TICKET_TEST_DB"), reason="Requires disposable migrated PostgreSQL"
)
async def test_parallel_postgres(monkeypatch):
    engine = create_async_engine(os.environ["TICKET_TEST_DB"])
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    changes = []

    async def database():
        async with sessions() as db:
            yield db

    async def mock(req):
        if req.url.path == "/users/me":
            who = jwt.decode(req.headers["Authorization"].split()[1],
                             settings.jwt_secret_key, algorithms=["HS256"])["sub"]
            return httpx.Response(200, json={"id": int(who), "email": "test@example.com"})
        if req.url.path == "/events/10":
            return httpx.Response(
                200,
                json={
                    "id": 10,
                    "price": "45.00",
                    "available_tickets": 58,
                    "seat_layout": "jazz-72",
                    "date_time": "2099-01-01T10:00:00Z",
                },
            )
        if req.method == "PATCH":
            changes.append(req.headers["Idempotency-Key"])
            await asyncio.sleep(0.08)
            return httpx.Response(204)
        return httpx.Response(
            200,
            json={
                "id": 1,
                "email": "test@example.com",
                "price": "25.00",
                "available_tickets": 1,
            },
        )

    async def upstream():
        async with httpx.AsyncClient(transport=httpx.MockTransport(mock)) as h:
            yield h

    app.dependency_overrides.update({get_db: database, client: upstream})
    auth = jwt.encode(
        {"sub": "1", "exp": int(time.time()) + 180},
        settings.jwt_secret_key,
        algorithm="HS256",
    )
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
            headers={
                "Authorization": "Bearer " + auth,
                "Idempotency-Key": str(time.time_ns()),
            },
        ) as h:
            results = await asyncio.gather(
                *(h.post("/tickets", json={"event_id": 1}) for _ in range(8))
            )
            assert all(
                r.status_code == 201 or r.json()["error"]["code"] == "INVENTORY_PENDING"
                for r in results
            )
            ids = {r.json()["id"] for r in results if r.status_code == 201}
            assert len(ids) == 1
            tid = ids.pop()
            # A burst of resend requests must produce one SMTP submission.
            from unittest.mock import AsyncMock
            mail = AsyncMock(return_value="accepted")
            monkeypatch.setattr("app.main.send_confirmation", mail)
            monkeypatch.setattr(settings, "smtp_host", "mail")
            replies = await asyncio.gather(
                *(h.post(f"/tickets/{tid}/email", json={}) for _ in range(8))
            )
            assert sorted(r.status_code for r in replies) == [202] + [429] * 7
            mail.assert_awaited_once()
            assert (await h.get(f"/tickets/{tid}/email")).json()["state"] == "accepted"
            monkeypatch.setattr(settings, "smtp_host", "")
            results = await asyncio.gather(
                *(h.delete(f"/tickets/{tid}") for _ in range(8))
            )
            assert any(r.status_code == 200 for r in results)
            assert all(
                r.status_code == 200 or r.json()["error"]["code"] == "INVENTORY_PENDING"
                for r in results
            )
            assert changes == [f"ticket-{tid}-reserving", f"ticket-{tid}-returning"]
            assert (await h.get(f"/tickets/{tid}")).json()["status"] == "cancelled"
            # Eight distinct orders competing for one seat.
            results = await asyncio.gather(
                *(
                    h.post(
                        "/tickets",
                        json={"event_id": 10, "seat": "4-6"},
                        headers={"Idempotency-Key": f"{time.time_ns()}-{i}"},
                    )
                    for i in range(8)
                )
            )
            winners = [r.json() for r in results if r.status_code == 201]
            assert len(winners) == 1 and len(changes) == 3
            assert (
                sum(
                    r.status_code == 409 and r.json()["error"]["code"] == "SEAT_TAKEN"
                    for r in results
                )
                == 7
            )
            path = "/tickets/" + str(winners[0]["id"])
            invitation = (await h.post(path + "/gift")).json()
            recipients = ["Bearer " + jwt.encode(
                {"sub": str(uid), "exp": int(time.time()) + 120},
                settings.jwt_secret_key, algorithm="HS256",
            ) for uid in (2, 3)]
            attempts = await asyncio.gather(*(
                h.post("/tickets/me/redeem", json=invitation, headers={"Authorization": value})
                for value in recipients
            ))
            assert sorted(x.status_code for x in attempts) == [200, 409]
            owner = next(value for value, res in zip(recipients, attempts) if res.status_code == 200)
            assert (await h.delete(path)).status_code == 404
            assert (await h.delete(path, headers={"Authorization": owner})).status_code == 200
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
