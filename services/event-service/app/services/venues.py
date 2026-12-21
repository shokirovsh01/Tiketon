from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import APIError
from app.models import AdminAction, Event, Venue
from app.schemas import VenueIn


async def get_venue(db: AsyncSession, venue_id: int, lock: bool = False) -> Venue:
    query = select(Venue).where(Venue.id == venue_id)
    if lock:
        query = query.with_for_update(key_share=True)
    venue = await db.scalar(query)
    if venue is None:
        raise APIError(404, "VENUE_NOT_FOUND")
    return venue


async def list_venues(db: AsyncSession, page: int, size: int):
    total = await db.scalar(select(func.count()).select_from(Venue))
    items = await db.scalars(
        select(Venue).order_by(Venue.id).limit(size).offset((page - 1) * size)
    )
    return items.all(), total


async def create_venue(db: AsyncSession, data: VenueIn, *, actor: str) -> Venue:
    venue = Venue(**data.model_dump())
    db.add(venue)
    await db.flush()
    db.add(AdminAction(actor=actor[:64], action="venue.create", target=str(venue.id)))
    await db.commit()
    return venue


async def update_venue(db: AsyncSession, venue_id: int, data: VenueIn, *, actor: str) -> Venue:
    venue = await get_venue(db, venue_id, lock=True)
    largest = await db.scalar(
        select(func.max(Event.total_tickets)).where(Event.venue_id == venue_id)
    )
    if largest and data.capacity < largest:
        raise APIError(409, "CAPACITY_EXCEEDED")
    for field, value in data.model_dump().items():
        setattr(venue, field, value)
    db.add(AdminAction(actor=actor[:64], action="venue.update", target=str(venue_id)))
    await db.commit()
    return venue


async def delete_venue(db: AsyncSession, venue_id: int, *, actor: str) -> None:
    venue = await get_venue(db, venue_id)
    await db.delete(venue)
    try:
        db.add(AdminAction(actor=actor[:64], action="venue.delete", target=str(venue_id)))
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise APIError(409, "VENUE_HAS_EVENTS") from exc
