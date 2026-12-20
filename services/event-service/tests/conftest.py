import os
import time

os.environ.update(
    DATABASE_URL="sqlite+aiosqlite://",
    JWT_SECRET_KEY="test" * 10,
    INTERNAL_API_KEY="",
    REDIS_URL="",
    APP_TIMEZONE="Asia/Dushanbe",
)

import httpx  # noqa: E402
import jwt  # noqa: E402
import pytest  # noqa: E402
from sqlalchemy import event as sa_event  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402
from sqlalchemy.ext.asyncio import (  # noqa: E402
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool, StaticPool  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402

TEST_DB = os.getenv("EVENT_TEST_DB")
# Тесты удаляют таблицы, поэтому рабочую базу указать нельзя.
if TEST_DB and "test" not in (make_url(TEST_DB).database or ""):
    raise RuntimeError("EVENT_TEST_DB: имя базы должно содержать 'test'")


def token(role="attendee", **extra):
    claims = {
        "sub": "1",
        "email": "user@example.com",
        "role": role,
        "exp": int(time.time()) + 600,
        "type": "access",
    } | extra
    claims = {k: v for k, v in claims.items() if v is not None}
    encoded = jwt.encode(claims, settings.jwt_secret_key, algorithm="HS256")
    return {"Authorization": f"Bearer {encoded}"}


ADMIN = token("admin")
USER = token()


@pytest.fixture
async def make_session():
    if TEST_DB:
        engine = create_async_engine(TEST_DB, poolclass=NullPool)
    else:
        engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool)

        @sa_event.listens_for(engine.sync_engine, "connect")
        def enable_foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


@pytest.fixture
async def api(make_session):
    async def override():
        async with make_session() as session:
            yield session

    app.dependency_overrides[get_db] = override
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as http:
        yield http
    app.dependency_overrides.clear()


@pytest.fixture
def make_venue(api):
    async def create(**extra):
        body = {
            "name": "Kokhi Navruz",
            "city": "Dushanbe",
            "address": "Somoni 1",
            "capacity": 500,
        } | extra
        response = await api.post("/venues", json=body, headers=ADMIN)
        assert response.status_code == 201, response.text
        return response.json()

    return create


def event_body(venue_id, **extra):
    return {
        "venue_id": venue_id,
        "title": "Летний джаз-фестиваль",
        "category": "concert",
        "date_time": "2027-08-15T19:00:00Z",
        "total_tickets": 120,
        "price": 45.00,
    } | extra


@pytest.fixture
def make_event(api, make_venue):
    async def create(venue_id=None, **extra):
        venue_id = venue_id or (await make_venue())["id"]
        response = await api.post(
            "/events", json=event_body(venue_id, **extra), headers=ADMIN
        )
        assert response.status_code == 201, response.text
        return response.json()

    return create


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    error = response.json()["error"]
    assert set(error) == {"code", "message", "status"}
    assert (error["code"], error["status"]) == (code, status)
    assert error["message"]
