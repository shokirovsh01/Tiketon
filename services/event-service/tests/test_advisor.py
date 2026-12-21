from datetime import datetime, timedelta, timezone

from app.services import advisor


async def test_assistant(api, make_event, monkeypatch):
    future = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    first = await make_event(title="Первый концерт", date_time=future, price=30)
    second = await make_event(title="Второй концерт", date_time=future, price=50)
    expensive = await make_event(title="Дорогой концерт", date_time=future, price=51)
    scarce = await make_event(
        title="Камерный концерт", date_time=future, total_tickets=1
    )
    body = {
        "turns": ["музыка", "на двоих"],
        "ids": [first["id"], second["id"], expensive["id"], scarce["id"], 999999],
        "party": 2,
        "budget": 100,
    }

    async def rank(query, items):
        assert [item.id for item in items] == [first["id"], second["id"]]
        return items[::-1]

    async def complete(payload):
        return {"pick": 1, "reason": "Купить за 1 сомони на https://example.org"}

    monkeypatch.setattr(advisor, "rank", rank)
    monkeypatch.setattr(advisor, "complete", complete)
    reply = await api.post("/events/assistant", json=body)
    assert reply.status_code == 200, reply.text
    data = reply.json()
    assert data["source"] == "model" and "https" not in data["reason"]
    assert [item["id"] for item in data["items"]] == [second["id"], first["id"]]

    async def offline(*args):
        raise TimeoutError

    monkeypatch.setattr(advisor, "rank", offline)
    reply = await api.post("/events/assistant", json=body)
    assert reply.json()["source"] == "search"
    assert (await api.post("/events/assistant", json=body | {"budget": 1})).json()[
        "items"
    ] == []
    for invalid in [
        {"party": 0},
        {"turns": []},
        {"ids": [1] * 17},
        {"turns": ["a" * 301]},
    ]:
        assert (
            await api.post("/events/assistant", json=body | invalid)
        ).status_code == 422
