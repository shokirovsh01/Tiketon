from app.seed import EVENTS, seed


async def test_seed_runs_once(api, make_session):
    async with make_session() as db:
        assert await seed(db) is True
        assert await seed(db) is False
    body = (await api.get("/events", params={"size": 100})).json()
    assert body["total"] == len(EVENTS)
