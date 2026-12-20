import jwt
import pytest

from app.core.config import get_settings


@pytest.mark.anyio
async def test_registration_login_profile_refresh(client):
    body = {
        "email": "User@Example.com", "password": "strong-password-123",
        "first_name": "Aziz", "last_name": "Davlatov", "phone": "+992900000000",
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

    bad = await client.post("/login", json={"email": body["email"], "password": "invalid"})
    assert bad.status_code == 401
    login = await client.post("/login", json={"email": body["email"], "password": body["password"]})
    assert login.status_code == 200, login.text
    tokens = login.json()
    s = get_settings()
    access = jwt.decode(tokens["access_token"], s.jwt_secret_key, algorithms=["HS256"])
    refresh = jwt.decode(tokens["refresh_token"], s.jwt_secret_key, algorithms=["HS256"])
    assert access["sub"] == str(user["id"])
    assert access["type"] == "access" and refresh["type"] == "refresh"
    assert access["role"] == "attendee" and access["email"] == "user@example.com"
    assert isinstance(access["exp"], int)

    auth = {"Authorization": "Bearer " + tokens["access_token"]}
    me = await client.get("/users/me", headers=auth)
    assert me.status_code == 200 and me.json() == user
    other = await client.get(f'/users/{user["id"]}', headers=auth)
    assert other.status_code == 200 and other.json() == user
    updated = await client.put(f'/users/{user["id"]}', headers=auth, json={"first_name": "Али"})
    assert updated.status_code == 200 and updated.json()["first_name"] == "Али"
    ref = await client.post("/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert ref.status_code == 200

    refresh_auth = await client.get(
        "/users/me", headers={"Authorization": "Bearer " + tokens["refresh_token"]}
    )
    assert refresh_auth.status_code == 401
    invalid_refresh = await client.post("/refresh", json={"refresh_token": tokens["access_token"]})
    assert invalid_refresh.status_code == 401


@pytest.mark.anyio
async def test_errors_ownership_and_validation(client):
    first = await client.post("/register", json={"email": "a@example.com", "password": "password123"})
    second = await client.post("/register", json={"email": "b@example.com", "password": "password123"})
    assert first.status_code == second.status_code == 201
    login = await client.post("/login", json={"email": "a@example.com", "password": "password123"})
    auth = {"Authorization": "Bearer " + login.json()["access_token"]}
    forbidden = await client.put(
        f'/users/{second.json()["id"]}', headers=auth, json={"first_name": "Hijack"}
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["code"] == "FORBIDDEN"
    missing = await client.get("/users/999999", headers=auth)
    assert missing.status_code == 404
    unauthorized = await client.get("/users/me")
    assert unauthorized.status_code == 401
    invalid = await client.post("/register", json={"email": "not-email", "password": "short"})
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


@pytest.fixture
def anyio_backend():
    return "asyncio"
