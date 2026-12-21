from datetime import UTC, datetime, timedelta
from uuid import uuid4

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
                {**claims, "type": kind, **({"jti": str(uuid4())} if kind == "refresh" else {}), **(changes or {})}, key, algorithm="HS256"
            )

        async def call(token, kind=kind):
            if kind == "access":
                return await client.get(
                    "/users/me", headers={"Authorization": "Bearer " + token}
                )
            return await client.post("/refresh", json={"refresh_token": token})

        assert (await call(encode({"jti": str(uuid4())} if kind == "refresh" else {}))).status_code == 200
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
    from sqlalchemy.exc import OperationalError

    from app.db.session import get_db
    from app.main import app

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
async def test_refresh_rotation_and_blacklist(client, session_factory):
    from hashlib import sha256

    from sqlalchemy import select

    from app.models import RevokedRefreshToken

    user = (await client.post(
        "/register", json={"email": "rotate@example.com", "password": "password123"}
    )).json()
    pair = (await client.post(
        "/login", json={"email": user["email"], "password": "password123"}
    )).json()
    secret = get_settings().jwt_secret_key
    original = jwt.decode(pair["refresh_token"], secret, algorithms=["HS256"])
    assert original["jti"]
    assert (await client.get(
        "/users/me", headers={"Authorization": "Bearer " + pair["refresh_token"]}
    )).status_code == 401

    rotated = await client.post("/refresh", json={"refresh_token": pair["refresh_token"]})
    assert rotated.status_code == 200, rotated.text
    next_pair = rotated.json()
    fresh = jwt.decode(next_pair["refresh_token"], secret, algorithms=["HS256"])
    assert fresh["jti"] != original["jti"]
    assert next_pair["refresh_token"] != pair["refresh_token"]

    replay = await client.post("/refresh", json={"refresh_token": pair["refresh_token"]})
    assert replay.status_code == 401
    assert replay.json()["error"]["code"] == "INVALID_TOKEN"
    async with session_factory() as db:
        rows = (await db.scalars(select(RevokedRefreshToken))).all()
        assert len(rows) == 1
        assert rows[0].jti_hash == sha256(original["jti"].encode("ascii")).hexdigest()
        assert rows[0].jti_hash != pair["refresh_token"]

    logged_out = await client.post(
        "/logout", json={"refresh_token": next_pair["refresh_token"]}
    )
    assert logged_out.status_code == 200
    assert (await client.post(
        "/refresh", json={"refresh_token": next_pair["refresh_token"]}
    )).status_code == 401
    assert (await client.post(
        "/logout", json={"refresh_token": next_pair["refresh_token"]}
    )).status_code == 401
    # Logout only revokes refresh; already-issued access is still short-lived.
    assert (await client.get(
        "/users/me", headers={"Authorization": "Bearer " + next_pair["access_token"]}
    )).status_code == 200


@pytest.mark.anyio
async def test_refresh_missing_jti_and_wrong_token_types(client):
    user = (await client.post(
        "/register", json={"email": "legacy@example.com", "password": "password123"}
    )).json()
    secret = get_settings().jwt_secret_key
    claims = {
        "sub": str(user["id"]), "email": user["email"], "role": user["role"],
        "exp": datetime.now(UTC) + timedelta(minutes=10), "type": "refresh",
    }
    legacy = jwt.encode(claims, secret, algorithm="HS256")
    invalid_jti = jwt.encode({**claims, "jti": "not-a-uuid"}, secret, algorithm="HS256")
    for token in (legacy, invalid_jti):
        assert (await client.post(
            "/refresh", json={"refresh_token": token}
        )).status_code == 401


@pytest.mark.anyio
async def test_two_refresh_requests_cannot_both_succeed(client):
    import asyncio
    import os

    if not os.environ.get("USER_TEST_DATABASE_URL"):
        pytest.skip("Concurrent writes require real PostgreSQL, not SQLite StaticPool")

    await client.post(
        "/register", json={"email": "concurrent-refresh@example.com", "password": "password123"}
    )
    pair = (await client.post(
        "/login", json={"email": "concurrent-refresh@example.com", "password": "password123"}
    )).json()
    replies = await asyncio.gather(*[
        client.post("/refresh", json={"refresh_token": pair["refresh_token"]})
        for _ in range(2)
    ])
    assert sorted(reply.status_code for reply in replies) == [200, 401]
