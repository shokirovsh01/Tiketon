"""Add only missing demo experiences. Safe to run again on an existing catalogue."""

import asyncio
from datetime import datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.core.config import settings
from app.db.session import engine, sessions
from app.models import Event, Venue
from app.schemas import SEAT_LAYOUTS, as_utc
from app.services.cache import cache

# Each park/aquarium row is a separate activity during the same session.
SHOWS = [
    (
        "cinema-48",
        "За горизонтом",
        "cinema",
        5,
        20,
        55,
        "Кинотеатр «Орбита» · Зал 1",
        "Dushanbe",
        "пр. Рудаки",
        ["1-3", "3-5", "3-6"],
    ),
    (
        "bus-24",
        "Душанбе → Худжанд",
        "bus",
        6,
        8,
        120,
        "Автобус 17 · Экспресс",
        "Dushanbe",
        "Автовокзал Душанбе",
        ["2-3", "5-2"],
    ),
    (
        "park-24",
        "Парк огней",
        "park",
        7,
        17,
        65,
        "Луна-парк «Ситора»",
        "Dushanbe",
        "Городской парк",
        ["1-4", "4-3"],
    ),
    (
        "ocean-24",
        "Океанариум · Подводный мир",
        "ocean",
        8,
        12,
        90,
        "Океанариум «Марворид»",
        "Khujand",
        "Набережная Сырдарьи",
        ["2-5", "3-4"],
    ),
    (
        "opera-60",
        "Опера · Ночь в Самарканде",
        "opera",
        9,
        19,
        145,
        "Театр оперы · Большая сцена",
        "Dushanbe",
        "пр. Рудаки",
        ["2-1", "2-2", "5-7"],
    ),
]


async def add_experiences(db):
    known = set(await db.scalars(select(Event.seat_layout)))
    count = 0
    today = datetime.now(settings.tz).date()
    for (
        layout,
        title,
        category,
        offset,
        hour,
        price,
        name,
        city,
        address,
        blocked,
    ) in SHOWS:
        if layout in known:
            continue
        rows, width = SEAT_LAYOUTS[layout]
        venue = await db.scalar(select(Venue).filter_by(name=name, city=city))
        if not venue:
            venue = Venue(name=name, city=city, address=address, capacity=rows * width)
        capacity = rows * width - len(blocked)
        if venue.capacity < capacity:
            continue
        date = datetime.combine(today + timedelta(days=offset), time(hour), settings.tz)
        db.add(
            Event(
                venue=venue,
                title=title,
                category=category,
                date_time=as_utc(date),
                total_tickets=capacity,
                available_tickets=capacity,
                price=Decimal(price),
                currency="TJS",
                seat_layout=layout,
                blocked_seats=blocked,
            )
        )
        count += 1
    await db.commit()
    return count


async def main():
    try:
        async with sessions() as db:
            count = await add_experiences(db)
        if count:
            await cache.invalidate()
        print("Добавлено событий:", count)
    finally:
        await cache.close()
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
