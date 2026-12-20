import pytest
from conftest import ADMIN, USER, assert_error, event_body

JAZZ = {"seat_layout": "jazz-72", "blocked_seats": ["1-2", "6-12"]}


async def test_layout_is_returned_everywhere(api, make_event):
    event = await make_event(total_tickets=70, **JAZZ)
    assert event["seat_layout"] == "jazz-72"
    assert event["blocked_seats"] == ["1-2", "6-12"]
    assert (await api.get(f"/events/{event['id']}")).json() == event
    assert (await api.get("/events")).json()["items"] == [event]
    changed = await api.patch(
        f"/events/{event['id']}/tickets", json={"delta": -1}, headers=USER
    )
    assert changed.json() == event | {"available_tickets": 69}


async def test_event_without_layout_keeps_contract(api, make_event):
    event = await make_event()
    page = (await api.get("/events")).json()
    for item in (event, page["items"][0]):
        assert not {"seat_layout", "blocked_seats"} & set(item)


async def test_blocked_seats_are_sorted_and_unique(make_event):
    event = await make_event(
        total_tickets=1,
        seat_layout="jazz-72",
        blocked_seats=["2-10", "2-9", "1-1", "2-9"],
    )
    assert event["blocked_seats"] == ["1-1", "2-9", "2-10"]


@pytest.mark.parametrize(
    "layout,seats",
    [("jazz-72", 72), ("flight-36", 36), ("rail-24", 24), ("private-8", 8)],
)
async def test_tickets_fit_layout(api, make_venue, make_event, layout, seats):
    venue_id = (await make_venue())["id"]
    await make_event(venue_id, total_tickets=seats, seat_layout=layout)
    for extra in (
        {"total_tickets": seats + 1},
        {"total_tickets": seats, "blocked_seats": ["1-1"]},
    ):
        body = event_body(venue_id, seat_layout=layout, **extra)
        response = await api.post("/events", json=body, headers=ADMIN)
        assert_error(response, 422, "INVALID_REQUEST")


@pytest.mark.parametrize(
    "change",
    [
        {"seat_layout": "stadium"},
        {"seat_layout": None, "blocked_seats": ["1-1"]},
        {"seat_layout": "private-8", "blocked_seats": ["1-3"]},
        {"seat_layout": "private-8", "blocked_seats": ["5-1"]},
        {"seat_layout": "private-8", "blocked_seats": ["0-1"]},
        {"seat_layout": "private-8", "blocked_seats": ["first"]},
    ],
)
async def test_invalid_layout(api, make_venue, change):
    body = event_body((await make_venue())["id"], total_tickets=1, **change)
    response = await api.post("/events", json=body, headers=ADMIN)
    assert_error(response, 422, "INVALID_REQUEST")


async def test_layout_is_locked_after_first_sale(api, make_event):
    event = await make_event(total_tickets=8, seat_layout="private-8")
    url = f"/events/{event['id']}"
    body = event_body(event["venue_id"], total_tickets=8)
    await api.patch(f"{url}/tickets", json={"delta": -1}, headers=USER)
    response = await api.put(url, json=body, headers=ADMIN)
    assert_error(response, 409, "SEAT_LAYOUT_LOCKED")
    await api.patch(f"{url}/tickets", json={"delta": 1}, headers=USER)
    response = await api.put(url, json=body, headers=ADMIN)
    assert response.status_code == 200
    assert "seat_layout" not in response.json()


async def test_playbill_page_and_assets(api):
    page = await api.get("/events/")
    assert page.status_code == 200
    assert page.headers["Content-Type"].startswith("text/html")
    for name in ("events.css", "events.js"):
        assert f"/event-assets/{name}" in page.text
        assert (await api.get(f"/event-assets/{name}")).status_code == 200
    # Страница не должна перекрывать API.
    assert (await api.get("/events")).json()["items"] == []
    assert_error(await api.get("/events/1"), 404, "EVENT_NOT_FOUND")
