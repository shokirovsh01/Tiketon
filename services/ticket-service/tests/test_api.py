import json
import time
from unittest.mock import AsyncMock

import httpx
import jwt
import pytest
import pytest_asyncio

from app.db import Base, engine, settings
from app.main import app, client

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
        if path == "/events/14/tickets":
            raise httpx.ConnectError("connection refused")
        if path == "/events/15/tickets" and sum(r.url.path == path for r in calls) == 1:
            raise httpx.ConnectTimeout("connection timeout")
        if path == "/events/13":
            return httpx.Response(
                200,
                json={
                    "id": 13,
                    "seat_layout": "private-8",
                    "price": "12500.00",
                    "available_tickets": 7,
                },
            )
        if path in ("/events/11", "/events/12"):
            eid = int(path.split("/")[-1])
            return httpx.Response(
                200,
                json={
                    "id": eid,
                    "seat_layout": "flight-36" if eid == 11 else "rail-24",
                    "price": "100",
                    "available_tickets": 10,
                },
            )
        if path == "/events/18":
            return httpx.Response(200, json={
                "id": 18, "seat_layout": "cinema-48", "price": "55.00", "available_tickets": 45,
                "title": "=TEST()", "date_time": "2099-12-31T12:00:00Z", "currency": "TJS",
            })
        if path == "/events/10":
            return httpx.Response(
                200,
                json={
                    "id": 10,
                    "seat_layout": "jazz-72",
                    "blocked_seats": ["2-2"],
                    "price": "45",
                    "available_tickets": 4,
                },
            )
        if path == "/events/6/tickets" and json.loads(req.content)["delta"] == 1:
            raise httpx.ReadTimeout("lost cancellation")
        if path == "/events/7":
            return httpx.Response(
                200, json={"id": 7, "price": "NaN", "available_tickets": 1}
            )
        if path == "/events/5/tickets":
            raise httpx.ReadTimeout("lost confirmation")
        if path == "/users/me":
            uid = int(jwt.decode(
                req.headers["Authorization"].split()[1],
                settings.jwt_secret_key, algorithms=["HS256"],
            )["sub"])
            if uid in (1, 2):
                return httpx.Response(200, json={
                    "id": uid, "role": "admin" if uid == 2 else "attendee",
                    "email": f"test{uid if uid == 2 else ''}@example.com",
                })
            return httpx.Response(404, json={"error": {"code": "USER_NOT_FOUND"}})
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
    monkeypatch.setattr(settings, "smtp_host", "mail")
    mail = AsyncMock(return_value="test")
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
        assert [r.url.path for r in calls] == ["/users/me", "/events/2", "/events/2", "/events/2", "/users/me"]


async def test_auth(api):
    local, calls = api
    local.headers["Authorization"] = token(3)
    assert (await local.post("/tickets", json={"event_id": 1})).status_code == 404
    local.headers.clear()
    assert (await local.get("/tickets")).status_code == 401
    assert len(calls) == 1


async def test_uncertain_inventory(api):
    from app.reconcile import run

    local, calls = api
    for status in [503, 409]:
        result = await local.post("/tickets", json={"event_id": 5})
        assert result.status_code == status
        assert result.json()["error"]["code"] == "INVENTORY_PENDING"
    patches = [x for x in calls if x.method == "PATCH"]
    assert len(patches) == 1
    assert (await local.get("/tickets")).json() == []
    await run(patches[0].headers["Idempotency-Key"], "applied")
    assert (await local.post("/tickets", json={"event_id": 5})).json()[
        "status"
    ] == "confirmed"
    assert len([x for x in calls if x.method == "PATCH"]) == 1


async def test_uncertain_cancel(api):
    from app.reconcile import run

    local, calls = api
    t = (await local.post("/tickets", json={"event_id": 6})).json()
    path = f"/tickets/{t['id']}"
    for status in (503, 409):
        assert (await local.delete(path)).status_code == status
    await run(f"ticket-{t['id']}-returning", "applied")
    assert (await local.delete(path)).json()["status"] == "cancelled"
    assert len([x for x in calls if x.method == "PATCH"]) == 2


async def test_invalid_upstream_price(api):
    local, calls = api
    assert (await local.post("/tickets", json={"event_id": 7})).status_code == 502
    assert not any(x.method == "PATCH" for x in calls)


@pytest.mark.parametrize("claims", [{"type": "refresh"}, {"exp": 1}, {"sub": "-1"}])
async def test_invalid_token(api, claims):
    local, calls = api
    payload = {"sub": "1", "exp": int(time.time()) + 3600, **claims}
    local.headers["Authorization"] = "Bearer " + jwt.encode(
        payload, settings.jwt_secret_key, algorithm="HS256"
    )
    assert (await local.get("/tickets")).status_code == 401
    assert not calls


async def test_purchase_without_key(api):
    local, _ = api
    del local.headers["Idempotency-Key"]
    result = await local.post("/tickets", json={"event_id": 1})
    assert result.status_code == 201
    assert result.json()["idempotency_key"] is None
    assert (await local.get("/health")).json() == {"status": "ok"}


async def test_numbered_seat(api):
    local, calls = api

    async def buy(seat):
        return await local.post("/tickets", json={"event_id": 10, "seat": seat})

    assert (await buy(None)).status_code == 422
    assert (await buy("2-13")).status_code == 422
    assert (await buy("2-2")).status_code == 409
    ticket = (await buy("2-4")).json()
    assert ticket["seat"] == "2-4"
    assert (await buy("2-4")).json() == ticket
    assert (await buy("2-5")).json()["error"]["code"] == "KEY_CONFLICT"
    assert "2-4" in (await local.get("/ui/event/10")).json()["blocked_seats"]
    local.headers["Idempotency-Key"] = "new"
    assert (await buy("2-4")).json()["error"]["code"] == "SEAT_TAKEN"
    assert len([r for r in calls if r.method == "PATCH"]) == 1
    await local.delete("/tickets/" + str(ticket["id"]))
    assert "2-4" not in (await local.get("/ui/event/10")).json()["blocked_seats"]
    assert (await buy("2-4")).status_code == 201


async def test_transport_layouts(api):
    local, _ = api
    for eid, width in [(11, 6), (12, 4)]:
        local.headers["Idempotency-Key"] = str(eid)
        invalid = await local.post(
            "/tickets", json={"event_id": eid, "seat": f"1-{width+1}"}
        )
        assert invalid.status_code == 422
        valid = await local.post("/tickets", json={"event_id": eid, "seat": "2-4"})
        assert valid.status_code == 201
        assert valid.json()["seat"] == "2-4"
    tickets = (await local.get("/tickets")).json()
    await local.delete("/tickets/" + str(tickets[0]["id"]))
    assert (await local.get("/ui/event/11")).json()["blocked_seats"] == ["2-4"]
    assert (await local.get("/ui/event/12")).json()["blocked_seats"] == []


async def test_private_jet(api):
    local, _ = api
    for seat in ["5-1", "4-3", None]:
        assert (
            await local.post("/tickets", json={"event_id": 13, "seat": seat})
        ).status_code == 422
    result = await local.post("/tickets", json={"event_id": 13, "seat": "4-2"})
    assert result.status_code == 201 and result.json()["price"] == "12500.00"
    assert (
        await local.delete("/tickets/" + str(result.json()["id"]))
    ).status_code == 200


async def test_internal_header_only_sent_to_inventory(api, monkeypatch):
    local, calls = api
    monkeypatch.setattr(settings, "internal_api_key", "team-test")
    response = await local.post("/tickets", json={"event_id": 15})
    assert response.status_code == 201
    assert (
        await local.delete("/tickets/" + str(response.json()["id"]))
    ).status_code == 200
    patches = [r for r in calls if r.method == "PATCH"]
    assert len(patches) == 3
    assert (
        patches[0].headers["Idempotency-Key"] == patches[1].headers["Idempotency-Key"]
    )
    for r in calls:
        assert r.headers.get("X-Internal-Key") == (
            "team-test" if r.method == "PATCH" else None
        )


async def test_connection_refused_releases_order(api):
    local, calls = api
    response = await local.post("/tickets", json={"event_id": 14})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "INVENTORY_UNREACHABLE"
    assert len([r for r in calls if r.method == "PATCH"]) == 3
    assert (await local.get("/tickets")).json() == []
    assert (await local.post("/tickets", json={"event_id": 1})).status_code == 201


@pytest.mark.parametrize("blocked", [None, "1-2", ["5-1"], ["2-3"], [{}]])
async def test_invalid_seat_map(blocked):
    from fastapi import HTTPException

    from app.main import seat_layout

    with pytest.raises(HTTPException) as exc:
        seat_layout({"seat_layout": "private-8", "blocked_seats": blocked})
    assert exc.value.status_code == 502


async def test_out_of_range_ids(api):
    local, calls = api
    assert (await local.get("/tickets/2147483648")).status_code == 422
    assert (
        await local.post("/tickets", json={"event_id": 2147483648})
    ).status_code == 422
    assert [call.url.path for call in calls] == ["/users/me", "/users/me"]


async def test_admin_stats(api):
    local, _ = api
    path = "/tickets/admin/stats"
    assert (await local.get(path, headers={"Authorization": ""})).status_code == 401
    assert (await local.get(path)).status_code == 403
    admin = {"Authorization": token(2)}
    assert (await local.get(path, headers=admin)).json() == {"rows": []}
    ticket = (await local.post("/tickets", json={"event_id": 1})).json()
    await local.post(
        "/tickets", json={"event_id": 5}, headers={"Idempotency-Key": "pending"}
    )
    report = await local.get(path + "?days=7", headers=admin)
    assert report.headers["cache-control"] == "private, no-store"
    assert report.json()["rows"] == [
        dict(
            event_id=1,
            title=None,
            currency=None,
            status="confirmed",
            count=1,
            amount="45.10",
        )
    ]
    await local.delete(f"/tickets/{ticket['id']}")
    assert (await local.get(path, headers=admin)).json()["rows"][0][
        "status"
    ] == "cancelled"
    assert (await local.get(path + "?days=0", headers=admin)).status_code == 422

async def test_exam(api):
    local, calls = api
    seat = {"event_id": 11, "seat": "1-1"}
    admin = {"Authorization": token(2)}
    path = "/tickets/admin/check-in"
    hold = (await local.post("/tickets?hold=true", json=seat)).json()
    assert hold["status"] == "held" and 590 <= hold["seconds"] <= 600
    assert (await local.get("/tickets")).json() == []
    assert (await local.post("/tickets", json=seat, headers={"Idempotency-Key": "other"})).status_code == 409
    base = f"/tickets/{hold['id']}"
    assert (await local.get(base + "/qr")).status_code == 404
    assert (await local.post(base + "/demo-pay", headers={"Idempotency-Key": "wrong"})).status_code == 409
    for _ in range(2):
        assert (await local.post(base + "/demo-pay")).json()["status"] == "confirmed"
    assert len([r for r in calls if r.method == "PATCH"]) == 1
    data = (await local.get(base + "/qr")).json()
    assert (await local.post(path, json=data)).status_code == 403
    fake = {"code": data["code"][:-1] + ("0" if data["code"][-1] != "0" else "1")}
    assert (await local.post(path, headers=admin, json=fake)).status_code == 400
    assert (await local.post(path, headers=admin, json=data)).json()["status"] == "used"
    assert (await local.post(path, headers=admin, json=data)).status_code == 409
    assert (await local.delete(base)).status_code == 409
    row, = (await local.get("/tickets/admin/stats", headers=admin)).json()["rows"]
    assert (row["status"], row["amount"], row["count"]) == ("used", "100.00", 1)


async def test_hold_release_and_expiry(api, monkeypatch):
    from datetime import timedelta
    local, _ = api
    seat = {"event_id": 11, "seat": "1-1"}
    url = "/tickets?hold=true"
    hold = (await local.post(url, json=seat)).json()
    await local.delete(f"/tickets/{hold['id']}/hold")
    hold = (await local.post(url, json=seat)).json()
    monkeypatch.setattr("app.main.HOLD_TIME", timedelta(seconds=-1))
    assert (await local.post(f"/tickets/{hold['id']}/demo-pay")).status_code == 409
    assert "1-1" not in (await local.get("/ui/event/11")).json()["blocked_seats"]
    assert (await local.post("/tickets", json=seat)).status_code == 201


async def test_pdf_and_monitor(api, monkeypatch):
    local, _ = api
    admin = {"Authorization": token(2)}
    entry = (await local.post("/tickets", json={"event_id": 11, "seat": "2-3", "lang": "tg"})).json()
    path = f"/tickets/{entry['id']}"
    for lang in ("ru", "en", "tg"):
        pdf = await local.get(path + "/pdf?lang=" + lang)
        assert pdf.content.startswith(b"%PDF-")
        assert pdf.headers["content-type"] == "application/pdf"
        assert "no-store" in pdf.headers["cache-control"]
    assert (await local.get(path + "/pdf", headers=admin)).status_code == 404
    assert (await local.get(path + "/pdf?lang=xx")).status_code == 422
    await local.delete(path)
    assert (await local.get(path + "/pdf")).status_code == 409
    url = "/tickets/admin/health"
    assert (await local.get(url)).status_code == 403
    report = (await local.get(url, headers=admin)).json()
    assert {r["service"]:r["ok"] for r in report["services"]} == {
        "user":False, "event":False, "ticket":True
    }


async def test_email_lifecycle(api, monkeypatch):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import update

    from app.db import MailAttempt, sessions

    local, calls = api
    smtp = AsyncMock(return_value=({}, "queued"))
    monkeypatch.setattr("aiosmtplib.send", smtp)
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(settings, "smtp_port", 587)
    monkeypatch.setattr(settings, "smtp_user", "service@example.org")
    monkeypatch.setattr(settings, "smtp_password", "test-only")
    seat = {"event_id": 11, "seat": "1-1"}
    held = (await local.post("/tickets?hold=true", json=seat)).json()
    path = f"/tickets/{held['id']}"
    assert not smtp.called
    assert (await local.post(path + "/email")).status_code == 404
    for _ in range(2):
        assert (await local.post(path + "/demo-pay?lang=tg")).status_code == 200
    smtp.assert_awaited_once()
    message = smtp.await_args.args[0]
    assert "Чипта" in message["Subject"]
    assert next(message.iter_attachments()).get_payload(decode=True).startswith(b"%PDF-")
    assert smtp.await_args.kwargs["start_tls"] is True
    assert smtp.await_args.kwargs["recipients"] == ["test@example.com"]
    assert (await local.get(path + "/email")).json()["state"] == "accepted"
    assert (await local.post(path + "/email")).status_code == 429
    other = {"Authorization": token(2)}
    for method in ("GET", "POST"):
        assert (await local.request(method, path + "/email", headers=other)).status_code == 404
    async with sessions.begin() as db:
        await db.execute(update(MailAttempt).values(
            requested_at=datetime.now(timezone.utc) - timedelta(minutes=2)
        ))
    resend = await local.post(path + "/email?lang=en", json={"email":"other@example.com"})
    assert resend.status_code == 202
    assert smtp.await_args.kwargs["recipients"] == ["test@example.com"]
    assert "Ticket №" in smtp.await_args.args[0]["Subject"]
    assert smtp.await_count == 2
    assert len([call for call in calls if call.method == "PATCH"]) == 1
    assert (await local.delete(path)).status_code == 200
    assert (await local.post(path + "/email")).status_code == 409
    assert smtp.await_count == 2


async def test_gmail_handoff_and_rejection(api, monkeypatch, caplog):
    from app import gmail
    local, _ = api
    monkeypatch.setattr(settings, "smtp_gmail_account", "tester@gmail.com")
    monkeypatch.setattr(settings, "smtp_host", "ignored.example.org")
    monkeypatch.setattr(gmail, "app_password", lambda _: "test-only-fake")
    smtp = AsyncMock(side_effect=TimeoutError("test-only-fake"))
    monkeypatch.setattr("aiosmtplib.send", smtp)
    result = await local.post("/tickets", json={"event_id": 1})
    assert result.status_code == 201
    options = smtp.await_args.kwargs
    assert options["hostname"] == "smtp.gmail.com"
    assert options["port"] == 465 and options["use_tls"] and options["validate_certs"]
    assert options["username"] == "tester@gmail.com"
    assert options["recipients"] == ["test@example.com"]
    assert "test-only-fake" not in caplog.text
    path = f"/tickets/{result.json()['id']}"
    assert (await local.get(path + "/email")).json()["state"] == "failed"
    assert (await local.get(path + "/pdf")).content.startswith(b"%PDF-")
    assert (await local.get(path + "/qr")).status_code == 200
    assert (await local.get(path)).json()["status"] == "confirmed"


async def test_missing_gmail_never_falls_back(api, monkeypatch):
    from app import gmail
    local, _ = api
    monkeypatch.setattr(settings, "smtp_gmail_account", "tester@gmail.com")
    monkeypatch.setattr(settings, "smtp_host", "mail")
    def unavailable(_):
        raise RuntimeError("unavailable")
    monkeypatch.setattr(gmail, "app_password", unavailable)
    smtp = AsyncMock()
    monkeypatch.setattr("aiosmtplib.send", smtp)
    result = await local.post("/tickets", json={"event_id": 1})
    assert result.status_code == 201
    path = f"/tickets/{result.json()['id']}/email"
    assert (await local.get(path)).json()["state"] == "disabled"
    assert (await local.post(path)).status_code == 503
    smtp.assert_not_called()


async def test_rewards_and_promos(api):
    local, _ = api
    admin = {"Authorization":token(2)}
    offer = {"code":"EXAM","percent":20}
    path = "/tickets/admin/promos"
    assert (await local.post(path,json=offer)).status_code == 403
    assert (await local.post(path,json=offer,headers=admin)).status_code == 200
    data = {"event_id":11,"seat":"1-1","promo":"exam"}
    first = (await local.post("/tickets",json=data)).json()
    assert first["price"] == "80.00"
    qr = (await local.get(f"/tickets/{first['id']}/qr")).json()
    assert (await local.post("/tickets/admin/check-in",headers=admin,json=qr)).status_code==200
    assert (await local.get("/tickets/me/travel")).json()["points"] == 10
    assert (await local.post("/tickets/me/quote",json={"event_id":11})).json()["price"]=="99.00"
    assert (await local.post("/tickets/me/quote",json=data)).json()["price"]=="80.00"
    await local.post(path,json={**offer,"percent":0},headers=admin)
    assert (await local.post("/tickets/me/quote",json=data)).status_code==422


async def test_alerts(api,monkeypatch):
    from datetime import datetime, timedelta, timezone

    from app import alerts
    from app.db import sessions
    local,_=api
    now=datetime.now(timezone.utc)
    event = {
        "id": 11,
        "price": "100",
        "available_tickets": 0,
        "title": "Душанбе → Дубай",
        "date_time": (now + timedelta(hours=8)).isoformat(),
    }
    original = app.dependency_overrides[client]

    def mock(req):
        if req.url.path == "/users/me":
            return httpx.Response(200, json={"id": 1, "email": "test@example.com"})
        if req.method == "PATCH":
            return httpx.Response(204)
        return httpx.Response(200, json=event)

    monkeypatch.setattr(settings, "smtp_host", "mail")
    sent = AsyncMock(return_value="test")
    monkeypatch.setattr(alerts, "send_confirmation", sent)
    monkeypatch.setattr("app.main.send_confirmation",AsyncMock(return_value="test"))
    async with httpx.AsyncClient(transport=httpx.MockTransport(mock)) as h:
        async def dependency():
            yield h
        app.dependency_overrides[client]=dependency
        url="/tickets/me/alerts"
        body={"event":11,"kind":"wait"}
        for _ in range(2):
            assert (await local.post(url,json=body)).status_code==200
        event["available_tickets"]=1
        async with sessions.begin() as db:
            assert await alerts.process(db,h,now+timedelta(minutes=1))
        assert sent.await_count==1
        body["kind"]="reminder"
        assert (await local.post(url,json=body)).status_code==409
        t=(await local.post("/tickets",json={"event_id":11})).json()
        ics=await local.get(f"/tickets/{t['id']}/calendar")
        assert "BEGIN:VEVENT" in ics.text
        assert (await local.post(url,json=body)).status_code==200
        async with sessions.begin() as db:
            assert await alerts.process(db,h,now+timedelta(minutes=1))
            assert not await alerts.process(db,h,now+timedelta(minutes=1))
        assert sent.await_count==2
        app.dependency_overrides[client]=original


async def test_gift_revocation_redeem_and_checkin(api):
    local, calls = api
    admin = {"Authorization": token(2)}
    purchase = await local.post("/tickets", json={"event_id": 18, "seat": "3-8"})
    url = "/tickets/" + str(purchase.json()["id"])
    code = (await local.get(url + "/qr")).json()
    assert (await local.post(url + "/gift", headers=admin)).status_code == 409
    issued = (await local.post(url + "/gift")).json()
    assert "token" not in (await local.get(url + "/gift")).json()
    redeem = "/tickets/me/redeem"
    assert (await local.post(redeem, json=issued)).status_code == 409
    assert (await local.delete(url + "/gift")).status_code == 200
    assert (await local.post(redeem, json=issued, headers=admin)).status_code == 409
    issued = (await local.post(url + "/gift")).json()
    assert (await local.post(redeem, json=issued, headers=admin)).status_code == 200
    assert (await local.post(redeem, json=issued, headers=admin)).status_code == 409
    assert (await local.post(url + "/gift", headers=admin)).status_code == 409
    assert (await local.delete(url)).status_code == 404
    assert (await local.get(url + "/qr")).status_code == 404
    assert (await local.get(url + "/pdf")).status_code == 404
    assert (await local.post("/tickets/admin/check-in", json=code, headers=admin)).status_code == 400
    updated = (await local.get(url + "/qr", headers=admin)).json()
    assert code != updated
    assert (await local.post("/tickets/admin/check-in", json=updated, headers=admin)).status_code == 200
    assert len([r for r in calls if r.method == "PATCH"]) == 1


async def test_reports_and_permission_checks(api):
    from io import BytesIO
    from zipfile import ZipFile
    local, _ = api
    admin = {"Authorization": token(2)}
    for suffix in ("history", "pulse", "report.xlsx", "occupancy/18"):
        assert (await local.get("/tickets/admin/" + suffix)).status_code == 403
    assert (await local.post("/tickets", json={"event_id": 18, "seat": "3-9"})).status_code == 422
    ticket = (await local.post("/tickets", json={"event_id": 18, "seat": "3-8"})).json()
    assert (await local.get("/tickets/admin/occupancy/18", headers=admin)).json()["seats"] == {"3-8": "confirmed"}
    pulse = (await local.get("/tickets/admin/pulse", headers=admin)).json()["bins"]
    assert len(pulse) == 24 and sum(x["count"] for x in pulse) == 1
    file = (await local.get("/tickets/admin/report.xlsx?days=7", headers=admin)).content
    with ZipFile(BytesIO(file)) as book:
        assert b"=TEST()" in book.read("xl/sharedStrings.xml")
        assert b"<f>" not in book.read("xl/worksheets/sheet1.xml")
    history = (await local.get("/tickets/admin/history", headers=admin)).json()
    assert history[0]["action"] == "report.xlsx"
    for provider in ("apple", "google"):
        path = f"/tickets/{ticket['id']}/wallet/{provider}"
        assert (await local.get(path, headers=admin)).status_code == 404
        assert (await local.get(path)).status_code == 503


async def test_wallet_signatures_with_temporary_issuers(api, monkeypatch, tmp_path):
    from datetime import datetime, timedelta, timezone
    from io import BytesIO
    from zipfile import ZipFile

    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives.serialization import pkcs7
    from cryptography.x509.oid import NameOID

    local, _ = api
    expires = datetime.now(timezone.utc)
    pem = serialization.Encoding.PEM
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    def cert(name):
        cn = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, name)])
        return (x509.CertificateBuilder().subject_name(cn).issuer_name(cn)
                .public_key(key.public_key()).serial_number(x509.random_serial_number())
                .not_valid_before(expires - timedelta(days=1)).not_valid_after(expires + timedelta(days=1))
                .sign(key, hashes.SHA256()))

    private = key.private_bytes(pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    def configure(name, data):
        path = tmp_path / name
        path.write_bytes(data)
        monkeypatch.setattr(settings, name, str(path))
    configure("apple_pass_key", private)
    configure("apple_pass_cert", cert("Ticket test").public_bytes(pem))
    configure("apple_wwdr_cert", cert("Intermediate test").public_bytes(pem))
    configure("google_wallet_service_account", json.dumps({
        "private_key": private.decode(), "client_email": "test@example.com",
    }).encode())
    monkeypatch.setattr(settings, "apple_team_id", "TEST")
    monkeypatch.setattr(settings, "apple_pass_type_id", "pass.example.ticket")
    monkeypatch.setattr(settings, "google_wallet_class_id", "1234.test")
    monkeypatch.setattr(settings, "google_wallet_origin", "https://example.com")
    assert (await local.get("/tickets/me/wallets")).json() == {"google": True, "apple": True}
    ticket = (await local.post("/tickets", json={"event_id": 18, "seat": "3-8"})).json()
    path = f"/tickets/{ticket['id']}"
    code = (await local.get(path + "/qr")).json()["code"]
    pkpass = await local.get(path + "/wallet/apple")
    assert pkpass.headers["content-type"] == "application/vnd.apple.pkpass"
    with ZipFile(BytesIO(pkpass.content)) as archive:
        assert len(pkcs7.load_der_pkcs7_certificates(archive.read("signature"))) == 2
        assert json.loads(archive.read("pass.json"))["barcodes"][0]["message"] == code
        assert set(json.loads(archive.read("manifest.json"))) == {
            "pass.json", "icon.png", "icon@2x.png", "icon@3x.png",
        }
    url = (await local.get(path + "/wallet/google")).json()["url"]
    assert url.startswith("https://pay.google.com/gp/v/save/")
    claims = jwt.decode(url.split("/")[-1], key.public_key(), algorithms=["RS256"], audience="google")
    obj = claims["payload"]["genericObjects"][0]
    assert obj["barcode"]["value"] == code and obj["classId"] == "1234.test"
    assert (await local.delete(path)).status_code == 200
    for kind in ("apple", "google"):
        assert (await local.get(path + "/wallet/" + kind)).status_code == 409


async def test_incident_recovery(api):
    from datetime import datetime, timedelta, timezone

    from app.db import sessions
    from app.monitoring import record
    local, _ = api
    now = datetime.now(timezone.utc)
    for ok in [True, False, False, True]:
        async with sessions.begin() as db:
            await record(db, "user", ok, now)
        now += timedelta(seconds=30)
    path = "/tickets/admin/incidents"
    assert (await local.get(path)).status_code == 403
    log = (await local.get(path, headers={"Authorization": token(2)})).json()
    assert len(log) == 1 and log[0]["ended"] and log[0]["service"] == "user"


async def test_activity_names_in_documents():
    from types import SimpleNamespace

    from app.main import activity

    ticket = SimpleNamespace(seat="3-1")
    assert activity({"seat_layout": "ocean-24"}, ticket, "ru") == "Медузы"
    assert activity({"seat_layout": "ocean-24"}, ticket, "en") == "Jellies"
    assert activity({"seat_layout": "park-24"}, ticket, "tg") == "Теппаҳо"
    assert activity({"seat_layout": "cinema-48"}, ticket, "en") == ""
