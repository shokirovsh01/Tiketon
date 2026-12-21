from typing import Annotated

from fastapi import APIRouter, Depends, Header, Path, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_admin, require_inventory_access
from app.db.session import get_db
from app.models import AdminAction, Event
from app.schemas import (
    MAX_INT,
    EventFilters,
    EventIn,
    EventOut,
    EventPage,
    TicketsChange,
    VenueIn,
    VenueOut,
    VenuePage,
)
from app.services import events, venues
from app.services.advisor import Advice, AdviceRequest, recommend
from app.services.cache import SearchCache, get_cache
from app.services.routes import Departure, publish

router = APIRouter()
DB = Annotated[AsyncSession, Depends(get_db)]
Cache = Annotated[SearchCache, Depends(get_cache)]
PathId = Annotated[int, Path(ge=1, le=MAX_INT)]
Admin = Annotated[dict, Depends(require_admin)]


@router.get("/events", response_model=EventPage, tags=["events"])
async def search(filters: Annotated[EventFilters, Query()], db: DB, cache: Cache):
    key = await cache.key(filters)
    body = await cache.get(key)
    state = "HIT"
    if body is None:
        state = "MISS"
        items, total = await events.search_events(db, filters)
        page = EventPage(items=items, total=total, page=filters.page, size=filters.size)
        body = page.model_dump_json(exclude_none=True).encode()
        await cache.set(key, body)
    headers = {"X-Cache": state} if key else None
    return Response(body, media_type="application/json", headers=headers)


@router.get(
    "/events/{id}",
    response_model=EventOut,
    response_model_exclude_none=True,
    tags=["events"],
)
async def read_event(id: PathId, db: DB):
    return await events.get_event(db, id)


@router.post(
    "/events/assistant",
    response_model=Advice,
    response_model_exclude_none=True,
    tags=["events"],
)
async def assistant(body: AdviceRequest, db: DB):
    return await recommend(db, body)


@router.post(
    "/events/routes", status_code=201, response_model=EventOut, tags=["events"]
)
async def publish_departure(body: Departure, db: DB, cache: Cache, admin: Admin):
    departure = await publish(db, body, admin["sub"])
    await cache.invalidate()
    return departure


@router.post(
    "/events",
    response_model=EventOut,
    response_model_exclude_none=True,
    status_code=201,
    tags=["events"],
)
async def create_event(body: EventIn, db: DB, cache: Cache, admin: Admin):
    event = await events.create_event(db, body, actor=admin["sub"])
    await cache.invalidate()
    return event


@router.put(
    "/events/{id}",
    response_model=EventOut,
    response_model_exclude_none=True,
    tags=["events"],
)
async def update_event(id: PathId, body: EventIn, db: DB, cache: Cache, admin: Admin):
    event = await events.update_event(db, id, body, actor=admin["sub"])
    await cache.invalidate()
    return event


@router.delete("/events/{id}", status_code=204, tags=["events"])
async def delete_event(id: PathId, db: DB, cache: Cache, admin: Admin):
    await events.delete_event(db, id, actor=admin["sub"])
    await cache.invalidate()
    return Response(status_code=204)


@router.patch(
    "/events/{id}/tickets",
    response_model=EventOut,
    response_model_exclude_none=True,
    dependencies=[Depends(require_inventory_access)],
    tags=["inventory"],
)
async def change_tickets(
    id: PathId,
    body: TicketsChange,
    db: DB,
    key: Annotated[
        str | None,
        Header(
            alias="Idempotency-Key", min_length=1, max_length=128, pattern=r"^[!-~]+$"
        ),
    ] = None,
):
    return await events.change_tickets(db, id, body.delta, key)


@router.get("/venues", response_model=VenuePage, tags=["venues"])
async def list_venues(
    db: DB,
    page: Annotated[int, Query(ge=1, le=100_000)] = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    items, total = await venues.list_venues(db, page, size)
    return {"items": items, "total": total, "page": page, "size": size}


@router.get("/venues/{id}", response_model=VenueOut, tags=["venues"])
async def read_venue(id: PathId, db: DB):
    return await venues.get_venue(db, id)


@router.post(
    "/venues",
    response_model=VenueOut,
    status_code=201,
    tags=["venues"],
)
async def create_venue(body: VenueIn, db: DB, admin: Admin):
    return await venues.create_venue(db, body, actor=admin["sub"])


@router.put("/venues/{id}", response_model=VenueOut, tags=["venues"])
async def update_venue(id: PathId, body: VenueIn, db: DB, cache: Cache, admin: Admin):
    venue = await venues.update_venue(db, id, body, actor=admin["sub"])
    # Название и город площадки входят в результаты поиска.
    await cache.invalidate()
    return venue


@router.delete("/venues/{id}", status_code=204, tags=["venues"])
async def delete_venue(id: PathId, db: DB, admin: Admin):
    await venues.delete_venue(db, id, actor=admin["sub"])
    return Response(status_code=204)


@router.get("/health", tags=["health"])
async def health(db: DB):
    await db.execute(select(Event.id).limit(1))
    return {"status": "ok"}


@router.get("/events/admin/history", tags=["admin"])
async def history(db: DB, _: Admin, before: int = Query(MAX_INT, ge=1, le=MAX_INT)):
    return (
        await db.scalars(
            select(AdminAction)
            .where(AdminAction.id < before)
            .order_by(AdminAction.id.desc())
            .limit(50)
        )
    ).all()
