from app.experiences import SHOWS, add_experiences
from app.schemas import SEAT_LAYOUTS
from app.seed import EVENTS, SEATED_EVENTS, seed


async def test_seed_runs_once(api, make_session):
    async with make_session() as db:
        assert await seed(db) is True
        assert await seed(db) is False
        assert await add_experiences(db) == 0
    body = (await api.get("/events", params={"size": 100})).json()
    assert body["total"] == len(EVENTS) + len(SEATED_EVENTS) + len(SHOWS)
    layouts = {item.get("seat_layout") for item in body["items"]}
    assert layouts == {None, *SEAT_LAYOUTS}
