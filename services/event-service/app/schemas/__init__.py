from datetime import date as Day
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)

MAX_INT = 2_147_483_647

# Схемы зала, которые умеет показывать Ticket Service: ряды и места в ряду.
SEAT_LAYOUTS = {
    "jazz-72": (6, 12),
    "flight-36": (6, 6),
    "rail-24": (6, 4),
    "private-8": (4, 2),
    "cinema-48": (6, 8),
    "bus-24": (6, 4),
    "park-24": (4, 6),
    "ocean-24": (4, 6),
    "opera-60": (6, 10),
}
SeatLayout = Literal[*SEAT_LAYOUTS]

Id = Annotated[int, Field(ge=1, le=MAX_INT)]
Count = Annotated[int, Field(ge=1, le=MAX_INT)]


def text(max_length: int):
    # PostgreSQL не принимает нулевой байт в строках.
    return Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=max_length,
            pattern=r"^[^\x00]+$",
        ),
    ]


Category = Annotated[text(50), AfterValidator(str.lower)]


def as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


class VenueIn(BaseModel):
    name: text(200)
    city: text(100)
    address: text(300)
    capacity: Count


class VenueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    city: str
    address: str
    capacity: int


class EventIn(BaseModel):
    venue_id: Id
    title: text(200)
    category: Category
    date_time: AwareDatetime
    total_tickets: Count
    price: Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")] = "TJS"
    seat_layout: SeatLayout | None = None
    blocked_seats: Annotated[
        list[str],
        Field(max_length=100, description='Места не для продажи, например "1-2"'),
    ] = []

    @model_validator(mode="after")
    def check_seats(self):
        if self.seat_layout is None:
            if self.blocked_seats:
                raise ValueError("blocked_seats require seat_layout")
            return self
        rows, width = SEAT_LAYOUTS[self.seat_layout]
        seats = [f"{r}-{n}" for r in range(1, rows + 1) for n in range(1, width + 1)]
        blocked = set(self.blocked_seats)
        if not blocked <= set(seats):
            raise ValueError("blocked_seats are outside of the layout")
        if self.total_tickets > len(seats) - len(blocked):
            raise ValueError("total_tickets exceed seats available for sale")
        self.blocked_seats = [seat for seat in seats if seat in blocked]
        return self


class EventOut(BaseModel):
    """Контракт Event Service, раздел 4.2 ТЗ.

    seat_layout и blocked_seats есть только у мероприятий со схемой зала.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    venue_id: int
    venue_name: str
    title: str
    city: str
    category: str
    date_time: Annotated[datetime, AfterValidator(as_utc)]
    available_tickets: int
    # В контракте цена передаётся числом, а Pydantic по умолчанию отдаёт строку.
    price: Annotated[
        Decimal, PlainSerializer(float, return_type=float, when_used="json")
    ]
    currency: str
    seat_layout: str | None = None
    blocked_seats: list[str] | None = None

    @model_validator(mode="after")
    def hide_unused_seats(self):
        if self.seat_layout is None:
            self.blocked_seats = None
        return self


class EventFilters(BaseModel):
    city: text(100) | None = None
    category: Category | None = None
    date: Annotated[Day | None, Field(description="Один день")] = None
    date_from: Annotated[Day | None, Field(description="С этого дня")] = None
    date_to: Annotated[Day | None, Field(description="По этот день")] = None
    page: Annotated[int, Field(ge=1, le=100_000)] = 1
    size: Annotated[int, Field(ge=1, le=100)] = 20

    @model_validator(mode="after")
    def check_dates(self):
        if self.date and (self.date_from or self.date_to):
            raise ValueError("date cannot be combined with date_from or date_to")
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("date_from must not be after date_to")
        return self


class EventPage(BaseModel):
    items: list[EventOut]
    total: int
    page: int
    size: int


class VenuePage(BaseModel):
    items: list[VenueOut]
    total: int
    page: int
    size: int


class TicketsChange(BaseModel):
    delta: Literal[-1, 1] = Field(description="-1 резерв билета, 1 возврат")
