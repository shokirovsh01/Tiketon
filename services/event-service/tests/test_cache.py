import os
import uuid

import pytest
from conftest import ADMIN, USER, event_body
from redis.asyncio import Redis
from redis.exceptions import ConnectionError as RedisConnectionError
from sqlalchemy import event as sa_event

from app.main import app
from app.schemas import EventFilters
from app.services import cache as cache_module
from app.services.cache import SearchCache, create_cache, get_cache

TEST_REDIS = os.getenv("EVENT_TEST_REDIS")


class FakeRedis:
    def __init__(self):
        self.data, self.ttl = {}, {}

    async def get(self, key):
        return self.data.get(key)

    async def set(self, key, value, ex=None):
        self.data[key], self.ttl[key] = value, ex

    async def incr(self, key):
        self.data[key] = str(int(self.data.get(key, 0)) + 1).encode()


class BrokenRedis:
    async def fail(self, *_, **__):
        raise RedisConnectionError("down")

    get = set = incr = fail


@pytest.fixture
async def redis(monkeypatch):
    if not TEST_REDIS:
        yield FakeRedis()
        return
    # Отдельный префикс: тесты не видят и не удаляют чужие ключи.
    prefix = f"test:{uuid.uuid4()}"
    monkeypatch.setattr(cache_module, "PREFIX", prefix)
    monkeypatch.setattr(cache_module, "VERSION_KEY", f"{prefix}:version")
    client = Redis.from_url(TEST_REDIS)
    yield client
    if keys := await client.keys(f"{prefix}:*"):
        await client.delete(*keys)
    await client.aclose()


@pytest.fixture
def use_cache(api):
    def install(redis):
        app.dependency_overrides[get_cache] = lambda: SearchCache(redis, 60)

    return install


@pytest.fixture
def queries(make_session):
    """Считает SELECT, дошедшие до базы."""
    seen = []
    engine = make_session.kw["bind"].sync_engine

    def record(_conn, _cursor, statement, *_):
        if statement.lstrip().upper().startswith("SELECT"):
            seen.append(statement)

    sa_event.listen(engine, "before_cursor_execute", record)
    yield seen
    sa_event.remove(engine, "before_cursor_execute", record)


async def search(api, **params):
    response = await api.get("/events", params=params)
    assert response.status_code == 200, response.text
    return response


async def test_repeated_search_does_not_touch_database(
    api, redis, use_cache, queries, make_event
):
    use_cache(redis)
    await make_event()
    queries.clear()

    first = await search(api, city="Dushanbe", category="concert")
    assert first.headers["X-Cache"] == "MISS"
    assert queries
    queries.clear()
    for _ in range(20):
        again = await search(api, city="dushanbe", category="CONCERT")
        assert again.headers["X-Cache"] == "HIT"
        assert again.headers["Content-Type"] == first.headers["Content-Type"]
        assert again.json() == first.json()
    assert queries == []


async def test_cached_body_is_the_same_as_without_cache(
    api, redis, use_cache, make_event
):
    await make_event()
    plain = await search(api)
    assert "X-Cache" not in plain.headers
    use_cache(redis)
    assert (await search(api)).json() == plain.json()
    assert (await search(api)).json() == plain.json()


async def test_different_searches_are_cached_separately(
    api, redis, use_cache, make_event
):
    use_cache(redis)
    await make_event()
    for params in ({}, {"page": 2}, {"size": 5}, {"city": "Khujand"}):
        assert (await search(api, **params)).headers["X-Cache"] == "MISS"


async def test_entries_expire(api, redis, use_cache):
    use_cache(redis)
    await search(api)
    key = await SearchCache(redis, 60).key(EventFilters())
    ttl = redis.ttl[key] if isinstance(redis, FakeRedis) else await redis.ttl(key)
    assert 0 < ttl <= 60


async def test_admin_changes_reset_cache(api, redis, use_cache, make_event):
    use_cache(redis)
    event = await make_event()
    venue_id, url = event["venue_id"], f"/events/{event['id']}"

    async def assert_reset(response):
        assert response.is_success, response.text
        fresh = await search(api)
        assert fresh.headers["X-Cache"] == "MISS"
        assert (await search(api)).headers["X-Cache"] == "HIT"
        return fresh.json()

    await search(api)
    body = event_body(venue_id)
    page = await assert_reset(await api.post("/events", json=body, headers=ADMIN))
    assert page["total"] == 2
    page = await assert_reset(
        await api.put(url, json=body | {"title": "Новое"}, headers=ADMIN)
    )
    assert "Новое" in {item["title"] for item in page["items"]}
    venue = {"name": "Borbad", "city": "Dushanbe", "address": "x", "capacity": 900}
    page = await assert_reset(
        await api.put(f"/venues/{venue_id}", json=venue, headers=ADMIN)
    )
    assert {item["venue_name"] for item in page["items"]} == {"Borbad"}
    page = await assert_reset(await api.delete(url, headers=ADMIN))
    assert page["total"] == 1


async def test_purchase_keeps_cache_but_event_is_fresh(
    api, redis, use_cache, make_event
):
    use_cache(redis)
    event = await make_event(total_tickets=1)
    url = f"/events/{event['id']}"
    await search(api)
    await api.patch(f"{url}/tickets", json={"delta": -1}, headers=USER)

    assert (await search(api)).headers["X-Cache"] == "HIT"
    assert (await api.get(url)).json()["available_tickets"] == 0
    sold_out = await api.patch(f"{url}/tickets", json={"delta": -1}, headers=USER)
    assert sold_out.status_code == 409


async def test_stale_result_is_not_kept_after_reset(redis):
    cache, filters = SearchCache(redis, 60), EventFilters()
    key = await cache.key(filters)
    await cache.invalidate()
    await cache.set(key, b"stale")
    assert await cache.get(await cache.key(filters)) is None


async def test_search_and_changes_work_without_redis(api, use_cache, make_event):
    use_cache(BrokenRedis())
    await make_event()
    for _ in range(2):
        assert (await search(api)).json()["total"] == 1


async def test_unreachable_server_is_treated_as_miss():
    cache = create_cache("redis://127.0.0.1:1/0", 60)
    assert await cache.key(EventFilters()) is None
    await cache.invalidate()
    await cache.close()
