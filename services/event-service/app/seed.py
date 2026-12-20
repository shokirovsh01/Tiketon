"""Тестовые данные. Запуск: python -m app.seed"""

import asyncio
from datetime import datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import engine, sessions
from app.models import Event, Venue
from app.schemas import as_utc
from app.services.cache import cache

VENUES = {
    "navruz": ("Кохи Навруз", "Dushanbe", "пр. Исмоили Сомони", 1200),
    "borbad": ("Кохи Борбад", "Dushanbe", "пр. Исмоили Сомони", 2000),
    "theatre": ("Театр имени Лахути", "Dushanbe", "пр. Рудаки", 500),
    "arbob": ("Дворец Арбоб", "Khujand", "пос. Арбоб", 800),
}
# площадка, название, категория, через сколько дней, время, билеты, цена
EVENTS = [
    ("navruz", "Летний джаз-фестиваль", "concert", 14, 19, 120, "45.00"),
    ("borbad", "Симфонический вечер", "concert", 21, 18, 600, "80.00"),
    ("borbad", "Вечер шашмакома", "concert", 35, 18, 400, "60.00"),
    ("theatre", "Рустам и Сухроб", "theatre", 10, 18, 300, "35.50"),
    ("theatre", "Детский спектакль", "theatre", 12, 11, 250, "20.00"),
    ("navruz", "Выставка ремёсел", "exhibition", 7, 10, 500, "0.00"),
    ("arbob", "Концерт народной музыки", "concert", 28, 18, 350, "40.00"),
    ("arbob", "Последний билет", "concert", 30, 19, 1, "99.99"),
]


async def seed(db: AsyncSession) -> bool:
    """Заполняет пустую базу. Если площадки уже есть, ничего не делает."""
    if await db.scalar(select(Venue.id).limit(1)):
        return False
    venues = {
        key: Venue(name=name, city=city, address=address, capacity=capacity)
        for key, (name, city, address, capacity) in VENUES.items()
    }
    today = datetime.now(settings.tz).date()
    for venue, title, category, days, hour, tickets, price in EVENTS:
        starts = datetime.combine(today + timedelta(days=days), time(hour), settings.tz)
        db.add(
            Event(
                venue=venues[venue],
                title=title,
                category=category,
                date_time=as_utc(starts),
                total_tickets=tickets,
                available_tickets=tickets,
                price=Decimal(price),
                currency="TJS",
            )
        )
    db.add_all(venues.values())
    await db.commit()
    return True


async def main():
    try:
        async with sessions() as db:
            created = await seed(db)
        if created:
            await cache.invalidate()
        print("Тестовые данные добавлены" if created else "База уже заполнена")
    finally:
        await cache.close()
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
