import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from conftest import ADMIN, TEST_DB, USER

URL = "/events/routes"


def departure(**changes):
    day = datetime.now(timezone.utc).replace(second=0, microsecond=0) + timedelta(
        days=3
    )
    return (
        dict(
            seat_layout="flight-36",
            number="TK 44",
            origin="Dushanbe",
            destination="Dubai",
            date_time=day.isoformat(),
            price="175.50",
            blocked_seats=["1-2"],
        )
        | changes
    )


@pytest.mark.parametrize(
    ("layout", "category", "size"),
    [
        ("flight-36", "flight", 36),
        ("private-8", "flight", 8),
        ("rail-24", "train", 24),
        ("bus-24", "bus", 24),
    ],
)
async def test_schedule(api, layout, category, size):
    data = departure(seat_layout=layout, carriage="3" if category == "train" else None)
    assert (await api.get("/events")).json()["total"] == 0
    result = await api.post(URL, json=data, headers=ADMIN)
    assert result.status_code == 201, result.text
    item = result.json()
    assert item["city"] == "Dushanbe" and item["title"] == "Душанбе → Дубай"
    assert item["seat_layout"] == layout and item["category"] == category
    assert item["price"] == 175.5 and item["currency"] == "TJS"
    assert item["blocked_seats"] == ["1-2"] and item["available_tickets"] == size - 1
    if category == "train":
        assert "Вагон 03" in item["venue_name"]
    assert (await api.get("/events", params={"category": category})).json()[
        "items"
    ] == [item]
    duplicate = data | dict(origin="Душанбе", number="tk44", destination="Худжанд")
    assert (await api.post(URL, json=duplicate, headers=ADMIN)).status_code == 409
    data["date_time"] = (
        datetime.fromisoformat(data["date_time"]) + timedelta(days=1)
    ).isoformat()
    assert (await api.post(URL, json=data, headers=ADMIN)).status_code == 201
    assert (await api.get("/venues")).json()["total"] == 1


@pytest.mark.parametrize(
    "changes",
    [
        dict(destination="Душанбе"),
        dict(destination="5"),
        dict(price="-1"),
        dict(price="0.001"),
        dict(date_time="2020-01-01T00:00:00Z"),
        dict(date_time="2040-01-01T00:00"),
        dict(seat_layout="cinema-48"),
        dict(seat_layout="rail-24"),
        dict(carriage="03"),
        dict(blocked_seats=["1-1", "1-1"]),
        dict(blocked_seats=["1-7"]),
        dict(
            seat_layout="private-8",
            blocked_seats=[f"{i}-{j}" for i in range(1, 5) for j in (1, 2)],
        ),
    ],
)
async def test_invalid_departure_leaves_no_venue(api, changes):
    assert (
        await api.post(URL, json=departure(**changes), headers=ADMIN)
    ).status_code == 422
    assert (await api.get("/venues")).json()["total"] == 0


async def test_only_admin(api):
    assert (await api.post(URL, json=departure())).status_code == 401
    assert (await api.post(URL, json=departure(), headers=USER)).status_code == 403
    assert (await api.get("/events")).json()["total"] == 0


@pytest.mark.skipif(not TEST_DB, reason="Requires independent PostgreSQL connections")
async def test_same_departure_concurrent(api):
    data = departure()
    responses = await asyncio.gather(
        *(api.post(URL, json=data, headers=ADMIN) for _ in range(4))
    )
    assert sorted(r.status_code for r in responses) == [201, 409, 409, 409]
    assert (await api.get("/events")).json()["total"] == 1
    assert (await api.get("/venues")).json()["total"] == 1
