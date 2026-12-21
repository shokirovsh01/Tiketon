"""Publish a scheduled departure and its seat inventory in one transaction."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import APIError
from app.models import AdminAction, Event, Venue
from app.schemas import SEAT_LAYOUTS, EventIn, as_utc, text
from app.services.events import create_event

TRANSPORT = {
    "flight-36": ("flight", "Рейс", "Аэропорт"),
    "private-8": ("flight", "Бизнес-джет", "Аэропорт"),
    "rail-24": ("train", "Поезд", "Вокзал"),
    "bus-24": ("bus", "Автобус", "Автовокзал"),
}
CITIES = {
    "Душанбе": ("Dushanbe",),
    "Худжанд": ("Khujand", "Хуҷанд"),
    "Дубай": ("Dubai",),
    "Ташкент": ("Tashkent", "Тошканд"),
}


class Departure(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    seat_layout: Literal[*TRANSPORT]
    origin: text(78)
    destination: text(78)
    number: Annotated[str, Field(max_length=18, pattern=r"^[\p{L}\d][\p{L}\d -]*$")]
    carriage: Annotated[str, Field(pattern=r"^[0-9]{1,3}$")] | None = None
    date_time: AwareDatetime
    price: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)]
    blocked_seats: list[str] = Field(default_factory=list, max_length=35)

    @field_validator("origin", "destination")
    @classmethod
    def city(cls, name: str) -> str:
        name = " ".join(name.split())
        if not any(c.isalpha() for c in name) or any(
            not c.isalpha() and c not in " -.'’" for c in name
        ):
            raise ValueError("Invalid city name")
        for label, aliases in CITIES.items():
            if name.casefold() in {s.casefold() for s in (label, *aliases)}:
                return label
        return name

    @model_validator(mode="after")
    def check(self):
        if self.origin.casefold() == self.destination.casefold():
            raise ValueError("Choose distinct cities")
        if (
            self.date_time <= datetime.now(timezone.utc)
            or self.date_time.second
            or self.date_time.microsecond
        ):
            raise ValueError("Use a future departure with minute precision")
        if self.seat_layout == "rail-24":
            if not self.carriage or not int(self.carriage):
                raise ValueError("Train requires a carriage")
            self.carriage = f"{int(self.carriage):02}"
        elif self.carriage is not None:
            raise ValueError("Only trains have carriages")
        self.number = "".join(self.number.upper().split())
        rows, width = SEAT_LAYOUTS[self.seat_layout]
        all_seats = {
            f"{r}-{n}" for r in range(1, rows + 1) for n in range(1, width + 1)
        }
        if not set(self.blocked_seats) < all_seats or len(
            set(self.blocked_seats)
        ) != len(self.blocked_seats):
            raise ValueError("Check the seat selection")
        return self


async def publish(db: AsyncSession, data: Departure, actor: str) -> Event:
    layout = data.seat_layout
    category, label, station = TRANSPORT[layout]
    rows, width = SEAT_LAYOUTS[layout]
    city = CITIES.get(data.origin, (data.origin,))[0]
    name = f"{label} {data.number}"
    if data.carriage:
        name += f" · Вагон {data.carriage}"
    when = as_utc(data.date_time)
    # Serialize publication per service, including the first insertion when no row
    # exists to lock yet. PostgreSQL releases the lock on commit or rollback.
    if db.get_bind().dialect.name == "postgresql":
        await db.execute(select(func.pg_advisory_xact_lock(94217, func.hashtext(name))))
    same_service = (func.lower(Venue.city) == city.lower(), Venue.name == name)
    existing = await db.scalar(
        select(Event.id)
        .join(Venue)
        .where(*same_service, Event.date_time == when)
        .limit(1)
    )
    if existing is not None:
        raise APIError(409, "DUPLICATE_DEPARTURE")
    venue = await db.scalar(
        select(Venue).where(*same_service, Venue.capacity == rows * width)
    )
    if venue is None:
        venue = Venue(
            name=name,
            city=city,
            address=f"{station} · {data.origin}",
            capacity=rows * width,
        )
        db.add(venue)
        await db.flush()
        db.add(
            AdminAction(actor=actor[:64], action="venue.create", target=str(venue.id))
        )
    body = EventIn(
        venue_id=venue.id,
        title=f"{data.origin} → {data.destination}",
        category=category,
        date_time=when,
        total_tickets=rows * width - len(data.blocked_seats),
        seat_layout=layout,
        blocked_seats=data.blocked_seats,
        price=data.price,
    )
    return await create_event(db, body, actor=actor)
