import pytest
from conftest import ADMIN, USER, assert_error, event_body, token

from app.db.session import get_db
from app.main import app


async def test_event_matches_contract(api, make_event):
    created = await make_event()
    response = await api.get(f"/events/{created['id']}")
    assert response.status_code == 200
    assert (
        response.json()
        == created
        == {
            "id": created["id"],
            "venue_id": created["venue_id"],
            "venue_name": "Kokhi Navruz",
            "title": "Летний джаз-фестиваль",
            "city": "Dushanbe",
            "category": "concert",
            "date_time": "2027-08-15T19:00:00Z",
            "available_tickets": 120,
            "price": 45.0,
            "currency": "TJS",
        }
    )
    assert isinstance(response.json()["price"], float)


async def test_date_time_is_returned_in_utc(make_event):
    event = await make_event(date_time="2027-08-15T19:00:00+05:00")
    assert event["date_time"] == "2027-08-15T14:00:00Z"


async def test_search_filters(api, make_venue, make_event):
    khujand = await make_venue(city="Khujand")
    jazz = await make_event()
    play = await make_event(category="Theatre", date_time="2027-09-01T10:00:00Z")
    folk = await make_event(khujand["id"])

    async def found(**params):
        response = await api.get("/events", params=params)
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["total"] == len(body["items"])
        return {item["id"] for item in body["items"]}

    assert await found() == {jazz["id"], play["id"], folk["id"]}
    assert await found(city="dushanbe") == {jazz["id"], play["id"]}
    assert await found(category="THEATRE") == {play["id"]}
    assert await found(city="Dushanbe", category="concert") == {jazz["id"]}
    assert await found(date_from="2027-08-20") == {play["id"]}
    assert await found(date_to="2027-08-20") == {jazz["id"], folk["id"]}
    assert await found(city="Nowhere") == set()


async def test_date_filter_uses_dushanbe_day(api, make_event):
    # 19:00 UTC 15 августа — это полночь 16 августа в Душанбе.
    await make_event(date_time="2027-08-15T19:00:00Z")
    before = await api.get("/events", params={"date": "2027-08-15"})
    after = await api.get("/events", params={"date": "2027-08-16"})
    assert (before.json()["total"], after.json()["total"]) == (0, 1)


async def test_pagination(api, make_venue, make_event):
    venue = await make_venue()
    ids = [(await make_event(venue["id"]))["id"] for _ in range(5)]
    seen = []
    for page in (1, 2, 3):
        body = (await api.get("/events", params={"page": page, "size": 2})).json()
        assert (body["total"], body["page"], body["size"]) == (5, page, 2)
        seen += [item["id"] for item in body["items"]]
    assert seen == ids


@pytest.mark.parametrize(
    "params",
    [
        {"page": 0},
        {"size": 101},
        {"date": "15.08.2027"},
        {"date": "9999-12-31"},
        {"date_from": "2027-09-01", "date_to": "2027-08-01"},
        {"date": "2027-08-15", "date_to": "2027-08-16"},
        {"city": "a\x00b"},
    ],
)
async def test_bad_search_params(api, params):
    assert_error(await api.get("/events", params=params), 422, "INVALID_REQUEST")


@pytest.mark.parametrize(
    "change",
    [
        {"price": -1},
        {"price": 10.999},
        {"total_tickets": 0},
        {"date_time": "2027-08-15T19:00:00"},
        {"currency": "somoni"},
        {"title": "   "},
    ],
)
async def test_bad_event_body(api, make_venue, change):
    body = event_body((await make_venue())["id"], **change)
    response = await api.post("/events", json=body, headers=ADMIN)
    assert_error(response, 422, "INVALID_REQUEST")


async def test_update_keeps_sold_tickets(api, make_event):
    event = await make_event(total_tickets=10)
    url = f"/events/{event['id']}"
    for _ in range(3):
        await api.patch(f"{url}/tickets", json={"delta": -1}, headers=USER)

    body = event_body(event["venue_id"], total_tickets=20, title="Новое")
    updated = await api.put(url, json=body, headers=ADMIN)
    assert updated.status_code == 200
    assert (updated.json()["available_tickets"], updated.json()["title"]) == (
        17,
        "Новое",
    )
    body["total_tickets"] = 2
    assert_error(await api.put(url, json=body, headers=ADMIN), 409, "TOTAL_BELOW_SOLD")


async def test_event_can_move_to_another_venue(api, make_venue, make_event):
    event = await make_event()
    other = await make_venue(name="Arbob", city="Khujand")
    response = await api.put(
        f"/events/{event['id']}", json=event_body(other["id"]), headers=ADMIN
    )
    assert (response.json()["venue_name"], response.json()["city"]) == (
        "Arbob",
        "Khujand",
    )


async def test_capacity_limits(api, make_venue, make_event):
    venue = await make_venue(capacity=100)
    body = event_body(venue["id"], total_tickets=101)
    response = await api.post("/events", json=body, headers=ADMIN)
    assert_error(response, 409, "CAPACITY_EXCEEDED")

    await make_event(venue["id"], total_tickets=100)
    smaller = {k: v for k, v in venue.items() if k != "id"} | {"capacity": 99}
    response = await api.put(f"/venues/{venue['id']}", json=smaller, headers=ADMIN)
    assert_error(response, 409, "CAPACITY_EXCEEDED")


async def test_delete_event(api, make_event):
    event = await make_event()
    url = f"/events/{event['id']}"
    await api.patch(f"{url}/tickets", json={"delta": -1}, headers=USER)
    assert_error(await api.delete(url, headers=ADMIN), 409, "EVENT_HAS_TICKETS")
    await api.patch(f"{url}/tickets", json={"delta": 1}, headers=USER)
    assert (await api.delete(url, headers=ADMIN)).status_code == 204
    assert_error(await api.get(url), 404, "EVENT_NOT_FOUND")
    assert_error(await api.delete(url, headers=ADMIN), 404, "EVENT_NOT_FOUND")


async def test_venue_crud(api, make_venue, make_event):
    venue = await make_venue()
    url = f"/venues/{venue['id']}"
    assert (await api.get(url)).json() == venue
    assert (await api.get("/venues")).json()["items"] == [venue]

    body = {k: v for k, v in venue.items() if k != "id"} | {"name": "Borbad"}
    assert (await api.put(url, json=body, headers=ADMIN)).json()["name"] == "Borbad"

    event = await make_event(venue["id"])
    assert_error(await api.delete(url, headers=ADMIN), 409, "VENUE_HAS_EVENTS")
    await api.delete(f"/events/{event['id']}", headers=ADMIN)
    assert (await api.delete(url, headers=ADMIN)).status_code == 204
    assert_error(await api.get(url), 404, "VENUE_NOT_FOUND")


async def test_event_requires_existing_venue(api):
    response = await api.post("/events", json=event_body(999), headers=ADMIN)
    assert_error(response, 404, "VENUE_NOT_FOUND")


@pytest.mark.parametrize(
    "method,url",
    [
        ("POST", "/events"),
        ("PUT", "/events/1"),
        ("DELETE", "/events/1"),
        ("POST", "/venues"),
        ("PUT", "/venues/1"),
        ("DELETE", "/venues/1"),
    ],
)
async def test_changes_require_admin(api, method, url):
    assert_error(await api.request(method, url, json={}), 401, "INVALID_TOKEN")
    response = await api.request(method, url, json={}, headers=USER)
    assert_error(response, 403, "FORBIDDEN")


@pytest.mark.parametrize(
    "headers",
    [
        token("admin", exp=1),
        token("admin", type="refresh"),
        token("admin", sub=None),
        {"Authorization": "Bearer broken"},
    ],
)
async def test_invalid_tokens(api, headers):
    response = await api.post("/events", json={}, headers=headers)
    assert_error(response, 401, "INVALID_TOKEN")


async def test_token_without_type_is_access(api, make_venue):
    body = event_body((await make_venue())["id"])
    response = await api.post("/events", json=body, headers=token("admin", type=None))
    assert response.status_code == 201


async def test_framework_errors_use_common_format(api):
    assert_error(await api.get("/unknown"), 404, "NOT_FOUND")
    assert_error(await api.patch("/events"), 405, "METHOD_NOT_ALLOWED")
    assert_error(await api.get("/events/abc"), 422, "INVALID_REQUEST")
    assert_error(await api.get("/events/99999999999"), 422, "INVALID_REQUEST")


@pytest.mark.parametrize(
    "failure,status,code",
    [
        (ConnectionRefusedError(), 503, "SERVICE_UNAVAILABLE"),
        (RuntimeError(), 500, "INTERNAL_ERROR"),
    ],
)
async def test_failures_use_common_format(api, failure, status, code):
    async def broken():
        raise failure
        yield

    app.dependency_overrides[get_db] = broken
    assert_error(await api.get("/events"), status, code)


async def test_health(api):
    assert (await api.get("/health")).json() == {"status": "ok"}


async def test_admin_history(api, make_event):
    event = await make_event()
    assert (await api.get("/events/admin/history", headers=USER)).status_code == 403
    assert (await api.delete(f"/events/{event['id']}", headers=ADMIN)).status_code == 204
    log = (await api.get("/events/admin/history", headers=ADMIN)).json()
    assert [row["action"] for row in log[:2]] == ["event.delete", "event.create"]
    assert log[0]["target"] == str(event["id"])
