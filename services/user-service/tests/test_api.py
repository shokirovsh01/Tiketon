from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
import pytest
from app.core.config import get_settings
from app.models import User


@pytest.mark.anyio
async def test_registration_login_profile_refresh(client):
    body = {
        "email": "User@Example.com",
        "password": "strong-password-123",
        "first_name": "Aziz",
        "last_name": "Davlatov",
        "phone": "+992900000000",
    }
    r = await client.post("/register", json=body)
    assert r.status_code == 201, r.text
    user = r.json()
    assert user["email"] == "user@example.com"
    assert user["role"] == "attendee"
    assert set(user) == {"id", "email", "first_name", "last_name", "phone", "role"}
    assert "password" not in r.text

    repeat = await client.post("/register", json=body)
    assert repeat.status_code == 409
    assert repeat.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"

    bad = await client.post(
        "/login", json={"email": body["email"], "password": "invalid"}
    )
    assert bad.status_code == 401
    login = await client.post(
        "/login", json={"email": body["email"], "password": body["password"]}
    )
    assert login.status_code == 200, login.text
    tokens = login.json()
    s = get_settings()
    access = jwt.decode(tokens["access_token"], s.jwt_secret_key, algorithms=["HS256"])
    refresh = jwt.decode(
        tokens["refresh_token"], s.jwt_secret_key, algorithms=["HS256"]
    )
    assert access["sub"] == str(user["id"])
    assert access["type"] == "access" and refresh["type"] == "refresh"
    assert access["role"] == "attendee" and access["email"] == "user@example.com"
    assert isinstance(access["exp"], int)

    auth = {"Authorization": "Bearer " + tokens["access_token"]}
    me = await client.get("/users/me", headers=auth)
    assert me.status_code == 200 and me.json() == user
    other = await client.get(f'/users/{user["id"]}', headers=auth)
    assert other.status_code == 200 and other.json() == user
    updated = await client.put(
        f'/users/{user["id"]}', headers=auth, json={"first_name": "Али"}
    )
    assert updated.status_code == 200 and updated.json()["first_name"] == "Али"
    ref = await client.post("/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert ref.status_code == 200

    refresh_auth = await client.get(
        "/users/me", headers={"Authorization": "Bearer " + tokens["refresh_token"]}
    )
    assert refresh_auth.status_code == 401
    invalid_refresh = await client.post(
        "/refresh", json={"refresh_token": tokens["access_token"]}
    )
    assert invalid_refresh.status_code == 401


@pytest.mark.anyio
async def test_errors_ownership_and_validation(client):
    first = await client.post(
        "/register", json={"email": "a@example.com", "password": "password123"}
    )
    second = await client.post(
        "/register", json={"email": "b@example.com", "password": "password123"}
    )
    assert first.status_code == second.status_code == 201
    login = await client.post(
        "/login", json={"email": "a@example.com", "password": "password123"}
    )
    auth = {"Authorization": "Bearer " + login.json()["access_token"]}
    forbidden = await client.put(
        f'/users/{second.json()["id"]}', headers=auth, json={"first_name": "Hijack"}
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["code"] == "FORBIDDEN"
    assert (await client.get("/users/me", headers=auth)).json() == first.json()
    assert (
        await client.get(f'/users/{second.json()["id"]}', headers=auth)
    ).json() == second.json()
    missing = await client.get("/users/999999", headers=auth)
    assert missing.status_code == 404
    unauthorized = await client.get("/users/me")
    assert unauthorized.status_code == 401
    invalid = await client.post(
        "/register", json={"email": "not-email", "password": "short"}
    )
    assert invalid.status_code == 422 and invalid.json()["error"]["status"] == 422


@pytest.mark.anyio
async def test_web_pages(client):
    for path in ("/login/", "/register/", "/profile/"):
        response = await client.get(path)
        assert response.status_code == 200, path
        assert "ticketon" in response.text
    assets = await client.get("/user-assets/common.js")
    assert assets.status_code == 200
    assert "sessionStorage.setItem" in assets.text


@pytest.mark.anyio
async def test_admin_updates_target_not_self(client, session_factory):

    admin = (
        await client.post(
            "/register",
            json={
                "email": "admin@example.com",
                "password": "password123",
                "first_name": "Admin",
            },
        )
    ).json()
    target = (
        await client.post(
            "/register",
            json={
                "email": "target@example.com",
                "password": "password123",
                "first_name": "Target",
                "last_name": "Keep",
                "role": "admin",
            },
        )
    ).json()
    assert target["role"] == "attendee"
    async with session_factory() as db:
        user = await db.get(User, admin["id"])
        user.role = "admin"
        await db.commit()
    tokens = (
        await client.post(
            "/login",
            json={
                "email": admin["email"],
                "password": "password123",
            },
        )
    ).json()
    auth = {"Authorization": "Bearer " + tokens["access_token"]}
    response = await client.put(
        f'/users/{target["id"]}',
        headers=auth,
        json={
            "first_name": "Changed",
            "phone": "+992123456789",
            "email": "hijack@example.com",
            "role": "admin",
        },
    )
    assert response.status_code == 200, response.text
    expected = {**target, "first_name": "Changed", "phone": "+992123456789"}
    assert response.json() == expected
    assert (await client.get(f'/users/{target["id"]}', headers=auth)).json() == expected
    assert (await client.get("/users/me", headers=auth)).json() == {
        **admin,
        "role": "admin",
    }
    for nonexistent in (0, -1, 999999, 2**32):
        missing = await client.put(
            f"/users/{nonexistent}",
            headers=auth,
            json={"first_name": "No change"},
        )
        assert missing.status_code == 404
        assert missing.json()["error"]["code"] == "USER_NOT_FOUND"
    assert (await client.get(f'/users/{target["id"]}', headers=auth)).json() == expected
    assert (await client.get("/users/me", headers=auth)).json() == {
        **admin,
        "role": "admin",
    }


@pytest.mark.anyio
async def test_bcrypt_boundary_and_hash_storage(client, session_factory):

    password = "я" * 36  # Exactly 72 UTF-8 bytes.
    body = {"email": "boundary@example.com", "password": password}
    result = await client.post("/register", json=body)
    assert result.status_code == 201, result.text
    assert (await client.post("/login", json=body)).status_code == 200
    assert (
        await client.post("/login", json={**body, "password": password + "x"})
    ).status_code == 401
    assert (
        await client.post(
            "/register",
            json={
                "email": "too-long@example.com",
                "password": password + "x",
            },
        )
    ).status_code == 422
    async with session_factory() as db:
        user = await db.get(User, result.json()["id"])
        assert user.hashed_password != password
        assert bcrypt.checkpw(password.encode(), user.hashed_password.encode())


@pytest.mark.anyio
async def test_jwt_invalid_claims_and_signature(client):
    user = (
        await client.post(
            "/register",
            json={
                "email": "jwt@example.com",
                "password": "password123",
            },
        )
    ).json()
    secret = get_settings().jwt_secret_key
    claims = {
        "sub": str(user["id"]),
        "email": user["email"],
        "role": user["role"],
        "exp": datetime.now(UTC) + timedelta(minutes=5),
    }
    variants = [
        {"sub": "²"},
        {"sub": "0"},
        {"sub": "-1"},
        {"sub": "2147483648"},
        {"sub": "x"},
        {"sub": "999999"},
        {"email": "another@example.com"},
        {"role": "admin"},
        {"exp": datetime.now(UTC) - timedelta(seconds=1)},
        {"exp": None},
        {"exp": "not-a-date"},
        {"exp": float("inf")},
    ]
    for kind in ("access", "refresh"):

        def encode(changes=None, key=secret, kind=kind):
            return jwt.encode(
                {**claims, "type": kind, **(changes or {})}, key, algorithm="HS256"
            )

        async def call(token, kind=kind):
            if kind == "access":
                return await client.get(
                    "/users/me", headers={"Authorization": "Bearer " + token}
                )
            return await client.post("/refresh", json={"refresh_token": token})

        assert (await call(encode())).status_code == 200
        invalid = [encode(changes) for changes in variants]
        invalid.extend(
            [
                encode(key="a-different-test-secret-at-least-32-characters"),
                "not.a.jwt",
                jwt.encode({**claims, "type": kind}, secret + "x", algorithm="HS384"),
                jwt.encode(
                    {k: v for k, v in claims.items() if k != "exp"} | {"type": kind},
                    secret,
                    algorithm="HS256",
                ),
            ]
        )
        for token in invalid:
            result = await call(token)
            assert result.status_code == 401, result.text
            assert result.json()["error"]["code"] == "INVALID_TOKEN"


@pytest.mark.anyio
async def test_profile_partial_update_and_invalid_fields(client):
    user = (
        await client.post(
            "/register",
            json={
                "email": "profile@example.com",
                "password": "password123",
                "first_name": "First",
                "last_name": "Last",
                "phone": "+992000000000",
            },
        )
    ).json()
    auth = {
        "Authorization": "Bearer "
        + (
            await client.post(
                "/login",
                json={
                    "email": user["email"],
                    "password": "password123",
                },
            )
        ).json()["access_token"]
    }
    path = f'/users/{user["id"]}'
    for fields in ({"first_name": "x" * 121}, {"phone": "x" * 33}, {"first_name": 123}):
        assert (await client.put(path, headers=auth, json=fields)).status_code == 422
    assert (await client.get(path, headers=auth)).json() == user
    update = await client.put(path, headers=auth, json={"phone": None, "role": "admin"})
    assert update.status_code == 200
    assert update.json() == {**user, "phone": None}
    assert (await client.put(path, headers=auth, json={})).json() == update.json()
    assert (await client.get("/users/2147483648", headers=auth)).status_code == 404


@pytest.mark.anyio
async def test_health_and_standalone_landing(client):
    assert (await client.get("/health")).json() == {"status": "ok"}
    response = await client.get("/")
    assert response.status_code == 307
    assert response.headers["location"] == "/login/"


@pytest.mark.anyio
async def test_health_reports_database_error(client):
    from app.db.session import get_db
    from app.main import app
    from sqlalchemy.exc import OperationalError

    class BrokenDatabase:
        async def execute(self, _):
            raise OperationalError("SELECT", {}, RuntimeError("database down"))

    async def broken_db():
        yield BrokenDatabase()

    app.dependency_overrides[get_db] = broken_db
    result = await client.get("/health")
    assert result.status_code == 503
    assert result.json()["error"]["code"] == "SERVICE_UNAVAILABLE"


@pytest.mark.anyio
async def test_role_change_and_deleted_account_reject_old_tokens(
    client, session_factory
):
    user = (
        await client.post(
            "/register",
            json={
                "email": "changed@example.com",
                "password": "password123",
            },
        )
    ).json()
    tokens = (
        await client.post(
            "/login",
            json={
                "email": user["email"],
                "password": "password123",
            },
        )
    ).json()
    async with session_factory() as db:
        account = await db.get(User, user["id"])
        account.role = "admin"
        await db.commit()

    async def assert_rejected(pair):
        assert (
            await client.get(
                "/users/me",
                headers={
                    "Authorization": "Bearer " + pair["access_token"],
                },
            )
        ).status_code == 401
        assert (
            await client.post(
                "/refresh",
                json={
                    "refresh_token": pair["refresh_token"],
                },
            )
        ).status_code == 401

    await assert_rejected(tokens)
    new_tokens = (
        await client.post(
            "/login",
            json={
                "email": user["email"],
                "password": "password123",
            },
        )
    ).json()
    async with session_factory() as db:
        account = await db.get(User, user["id"])
        await db.delete(account)
        await db.commit()
    await assert_rejected(new_tokens)


@pytest.mark.anyio
async def test_concurrent_duplicate_registration_postgres(client):
    import asyncio
    import os

    if not os.environ.get("USER_TEST_DATABASE_URL"):
        pytest.skip("Requires real PostgreSQL concurrency")
    body = {"email": "race@example.com", "password": "password123"}
    results = await asyncio.gather(
        *(client.post("/register", json=body) for _ in range(3))
    )
    assert sorted(r.status_code for r in results) == [201, 409, 409]
    assert (await client.post("/login", json=body)).status_code == 200


@pytest.mark.anyio
async def test_profiles_moderation_and_revocation(client, session_factory):
    async def account(email, admin=False):
        body = {"email": email, "password": "password123"}
        registered = (await client.post("/register", json=body)).json()
        if admin:
            async with session_factory() as db:
                (await db.get(User, registered["id"])).role = "admin"
                await db.commit()
        pair = (await client.post("/login", json=body)).json()
        return registered["id"], {"Authorization": "Bearer " + pair["access_token"]}, pair

    aid, admin, _ = await account("team@example.com", True)
    uid, auth, tokens = await account("guest@example.com")
    accounts = "/users/admin/accounts"
    assert (await client.get(accounts, headers=auth)).status_code == 403
    assert (await client.get("/users/admin/history", headers=auth)).status_code == 403
    data = (await client.get(accounts + "?q=guest", headers=admin)).json()
    assert data["total"] == 1 and data["items"][0]["id"] == uid
    assert "hashed_password" not in data["items"][0]
    for _ in range(2):
        response = await client.put("/users/me/favorites", headers=auth, json={"event": 14, "enabled": True})
        assert response.status_code == 200
    await client.put("/users/me/appearance", headers=auth, json={"cover": 3, "avatar": 2})
    assert (await client.get("/users/me/preferences", headers=auth)).json() == {
        "favorites": [14], "cover": 3, "avatar": 2,
    }
    assert (await client.get("/users/me/preferences", headers=admin)).json()["favorites"] == []
    assert (await client.put(f"{accounts}/{aid}", headers=admin, json={"blocked": True})).status_code == 403
    assert (await client.put(f"{accounts}/{uid}", headers=auth, json={"blocked": True})).status_code == 403
    assert (await client.put(f"{accounts}/{uid}", headers=admin, json={"blocked": True})).status_code == 200
    assert (await client.get("/users/me", headers=auth)).status_code == 403
    assert (await client.post("/refresh", json={"refresh_token": tokens["refresh_token"]})).status_code == 403
    login = {"email": "guest@example.com", "password": "password123"}
    assert (await client.post("/login", json=login)).status_code == 403
    assert (await client.put(f"{accounts}/{uid}", headers=admin, json={"blocked": False})).status_code == 200
    assert (await client.get("/users/me", headers=auth)).status_code == 401
    assert (await client.post("/login", json=login)).status_code == 200
    history = (await client.get("/users/admin/history", headers=admin)).json()
    assert [x["action"] for x in history] == ["user.unblock", "user.block"]
