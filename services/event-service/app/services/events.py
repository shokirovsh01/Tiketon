from datetime import date, datetime, time, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import APIError
from app.models import AdminAction, Event, InventoryOperation, Venue
from app.schemas import EventFilters, EventIn, as_utc
from app.services.venues import get_venue


def day_start(day: date) -> datetime:
    return as_utc(datetime.combine(day, time.min, settings.tz))


async def get_event(db: AsyncSession, event_id: int, lock: bool = False) -> Event:
    query = (
        select(Event)
        .where(Event.id == event_id)
        .execution_options(populate_existing=True)
    )
    if lock:
        query = query.with_for_update(of=Event, key_share=True)
    event = await db.scalar(query)
    if event is None:
        raise APIError(404, "EVENT_NOT_FOUND")
    return event


async def search_events(db: AsyncSession, filters: EventFilters):
    conditions = []
    if filters.city:
        conditions.append(
            Event.venue_id.in_(
                select(Venue.id).where(
                    func.lower(Venue.city) == func.lower(filters.city)
                )
            )
        )
    if filters.category:
        conditions.append(Event.category == filters.category)
    first = filters.date or filters.date_from
    last = filters.date or filters.date_to
    try:
        if first:
            conditions.append(Event.date_time >= day_start(first))
        if last:
            conditions.append(Event.date_time < day_start(last + timedelta(days=1)))
    except OverflowError as exc:
        raise APIError(422, "INVALID_REQUEST") from exc

    total = await db.scalar(select(func.count()).select_from(Event).where(*conditions))
    items = await db.scalars(
        select(Event)
        .where(*conditions)
        .order_by(Event.date_time, Event.id)
        .limit(filters.size)
        .offset((filters.page - 1) * filters.size)
    )
    return items.all(), total


async def check_capacity(db: AsyncSession, data: EventIn) -> None:
    # Блокировка не даёт одновременно уменьшить вместимость площадки.
    venue = await get_venue(db, data.venue_id, lock=True)
    if data.total_tickets > venue.capacity:
        raise APIError(409, "CAPACITY_EXCEEDED")


def event_values(data: EventIn) -> dict:
    return data.model_dump() | {"date_time": as_utc(data.date_time)}


async def create_event(db: AsyncSession, data: EventIn, *, actor: str) -> Event:
    await check_capacity(db, data)
    event = Event(**event_values(data), available_tickets=data.total_tickets)
    db.add(event)
    await db.flush()
    db.add(AdminAction(actor=actor[:64], action="event.create", target=str(event.id)))
    await db.commit()
    return await get_event(db, event.id)


async def update_event(db: AsyncSession, event_id: int, data: EventIn, *, actor: str) -> Event:
    event = await get_event(db, event_id, lock=True)
    await check_capacity(db, data)
    sold = event.total_tickets - event.available_tickets
    if data.total_tickets < sold:
        raise APIError(409, "TOTAL_BELOW_SOLD")
    if sold and data.seat_layout != event.seat_layout:
        raise APIError(409, "SEAT_LAYOUT_LOCKED")
    for field, value in event_values(data).items():
        setattr(event, field, value)
    event.available_tickets = data.total_tickets - sold
    db.add(AdminAction(actor=actor[:64], action="event.update", target=str(event_id)))
    await db.commit()
    return await get_event(db, event_id)


async def delete_event(db: AsyncSession, event_id: int, *, actor: str) -> None:
    result = await db.execute(
        delete(Event).where(
            Event.id == event_id, Event.available_tickets == Event.total_tickets
        )
    )
    if not result.rowcount:
        await get_event(db, event_id)
        raise APIError(409, "EVENT_HAS_TICKETS")
    db.add(AdminAction(actor=actor[:64], action="event.delete", target=str(event_id)))
    await db.commit()


async def change_tickets(
    db: AsyncSession, event_id: int, delta: int, key: str | None
) -> Event:
    """Атомарно меняет остаток. Повтор с тем же ключом ничего не меняет.

    Запись журнала и новый остаток фиксируются одной транзакцией, поэтому
    ключ есть в журнале только тогда, когда изменение действительно применено.
    """
    if key:
        db.add(InventoryOperation(key=key, event_id=event_id, delta=delta))
        try:
            # Параллельный запрос с тем же ключом ждёт здесь первый запрос.
            await db.flush()
        except IntegrityError as exc:
            await db.rollback()
            done = await db.get(InventoryOperation, key)
            if done and (done.event_id, done.delta) != (event_id, delta):
                raise APIError(409, "KEY_CONFLICT") from exc
            # Без записи в журнале ошибку вызвал внешний ключ: события нет.
            return await get_event(db, event_id)

    changed = Event.available_tickets + delta
    result = await db.execute(
        update(Event)
        .where(Event.id == event_id, changed >= 0, changed <= Event.total_tickets)
        .values(available_tickets=changed)
        .execution_options(synchronize_session=False)
    )
    if not result.rowcount:
        await db.rollback()
        await get_event(db, event_id)
        raise APIError(409, "EVENT_SOLD_OUT" if delta < 0 else "TICKETS_LIMIT_EXCEEDED")
    event = await get_event(db, event_id)
    await db.commit()
    return event
