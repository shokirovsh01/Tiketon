import asyncio

import pytest
from conftest import TEST_DB, USER, assert_error

from app.core.config import settings

postgres_only = pytest.mark.skipif(
    not TEST_DB, reason="нужна PostgreSQL в EVENT_TEST_DB"
)


@pytest.fixture
def change(api):
    async def send(event_id, delta, key=None, headers=USER):
        extra = {"Idempotency-Key": key} if key else {}
        return await api.patch(
            f"/events/{event_id}/tickets",
            json={"delta": delta},
            headers=headers | extra,
        )

    return send


@pytest.fixture
def left(api):
    async def read(event_id):
        return (await api.get(f"/events/{event_id}")).json()["available_tickets"]

    return read


async def test_reserve_until_sold_out(change, left, make_event):
    event = await make_event(total_tickets=2)
    assert (await change(event["id"], -1)).json()["available_tickets"] == 1
    assert (await change(event["id"], -1)).json()["available_tickets"] == 0
    assert_error(await change(event["id"], -1), 409, "EVENT_SOLD_OUT")
    assert await left(event["id"]) == 0


async def test_return_is_limited_by_total(change, left, make_event):
    event = await make_event(total_tickets=2)
    assert_error(await change(event["id"], 1), 409, "TICKETS_LIMIT_EXCEEDED")
    await change(event["id"], -1)
    assert (await change(event["id"], 1)).json()["available_tickets"] == 2


async def test_repeated_key_changes_once(change, left, make_event):
    event = await make_event(total_tickets=5)
    for _ in range(3):
        response = await change(event["id"], -1, "ticket-1-reserving")
        assert response.status_code == 200
        assert response.json()["available_tickets"] == 4
    assert (await change(event["id"], 1, "ticket-1-returning")).status_code == 200
    assert await left(event["id"]) == 5


async def test_key_of_another_operation(change, left, make_event):
    event = await make_event(total_tickets=5)
    other = await make_event(total_tickets=5)
    await change(event["id"], -1, "same")
    assert_error(await change(event["id"], 1, "same"), 409, "KEY_CONFLICT")
    assert_error(await change(other["id"], -1, "same"), 409, "KEY_CONFLICT")
    assert (await left(event["id"]), await left(other["id"])) == (4, 5)


async def test_rejected_operation_does_not_use_key(change, make_event):
    event = await make_event(total_tickets=1)
    await change(event["id"], -1, "first")
    assert_error(await change(event["id"], -1, "second"), 409, "EVENT_SOLD_OUT")
    await change(event["id"], 1, "first-return")
    response = await change(event["id"], -1, "second")
    assert response.json()["available_tickets"] == 0


@pytest.mark.parametrize("key", [None, "key"])
async def test_unknown_event(change, key):
    assert_error(await change(999, -1, key), 404, "EVENT_NOT_FOUND")


@pytest.mark.parametrize("delta", [0, 2, -5, "x", None])
async def test_invalid_delta(change, make_event, delta):
    event = await make_event()
    assert_error(await change(event["id"], delta), 422, "INVALID_REQUEST")


async def test_access(change, make_event, monkeypatch):
    event = await make_event()
    assert_error(await change(event["id"], -1, headers={}), 401, "INVALID_TOKEN")

    monkeypatch.setattr(settings, "internal_api_key", "service-secret")
    assert_error(await change(event["id"], -1), 403, "FORBIDDEN")
    wrong = USER | {"X-Internal-Key": "wrong"}
    assert_error(await change(event["id"], -1, headers=wrong), 403, "FORBIDDEN")
    right = USER | {"X-Internal-Key": "service-secret"}
    assert (await change(event["id"], -1, headers=right)).status_code == 200


@postgres_only
async def test_parallel_purchases_do_not_oversell(change, left, make_event):
    event = await make_event(total_tickets=10)
    responses = await asyncio.gather(
        *(change(event["id"], -1, f"ticket-{n}-reserving") for n in range(40))
    )
    codes = [response.status_code for response in responses]
    assert (codes.count(200), codes.count(409)) == (10, 30)
    assert await left(event["id"]) == 0


@postgres_only
async def test_parallel_requests_with_same_key(change, left, make_event):
    event = await make_event(total_tickets=10)
    responses = await asyncio.gather(
        *(change(event["id"], -1, "ticket-1-reserving") for _ in range(20))
    )
    assert {response.status_code for response in responses} == {200}
    assert await left(event["id"]) == 9


@postgres_only
async def test_update_during_purchases_keeps_sold(api, change, left, make_event):
    from conftest import ADMIN, event_body

    event = await make_event(total_tickets=50)
    body = event_body(event["venue_id"], total_tickets=100)
    responses = await asyncio.gather(
        *(change(event["id"], -1, f"ticket-{n}") for n in range(15)),
        api.put(f"/events/{event['id']}", json=body, headers=ADMIN),
        *(change(event["id"], -1, f"ticket-{n}") for n in range(15, 30)),
    )
    assert {response.status_code for response in responses} == {200}
    assert await left(event["id"]) == 70
