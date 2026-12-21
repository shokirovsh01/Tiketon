from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Venue(Base):
    __tablename__ = "venues"
    __table_args__ = (CheckConstraint("capacity > 0", name="ck_venues_capacity"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    city: Mapped[str] = mapped_column(String(100))
    address: Mapped[str] = mapped_column(String(300))
    capacity: Mapped[int]


Index("ix_venues_city_lower", func.lower(Venue.city))


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint("total_tickets > 0", name="ck_events_total"),
        CheckConstraint(
            "available_tickets >= 0 AND available_tickets <= total_tickets",
            name="ck_events_available",
        ),
        CheckConstraint("price >= 0", name="ck_events_price"),
        Index("ix_events_venue_id", "venue_id"),
        Index("ix_events_date_time", "date_time"),
        Index("ix_events_category_date_time", "category", "date_time"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    venue_id: Mapped[int] = mapped_column(ForeignKey("venues.id", ondelete="RESTRICT"))
    title: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(50))
    date_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    total_tickets: Mapped[int]
    available_tickets: Mapped[int]
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    currency: Mapped[str] = mapped_column(String(3))
    seat_layout: Mapped[str | None] = mapped_column(String(20))
    blocked_seats: Mapped[list[str]] = mapped_column(
        JSON, default=list, server_default="[]"
    )

    venue: Mapped[Venue] = relationship(lazy="joined", innerjoin=True)

    @property
    def venue_name(self) -> str:
        return self.venue.name

    @property
    def city(self) -> str:
        return self.venue.city


class InventoryOperation(Base):
    """Журнал применённых изменений остатка с ключом Idempotency-Key."""

    __tablename__ = "inventory_operations"

    key: Mapped[str] = mapped_column(String(128), primary_key=True)
    event_id: Mapped[int] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), index=True
    )
    delta: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class AdminAction(Base):
    __tablename__ = "admin_actions"
    id: Mapped[int] = mapped_column(primary_key=True)
    actor: Mapped[str] = mapped_column(String(64))
    action: Mapped[str] = mapped_column(String(48))
    target: Mapped[str] = mapped_column(String(120))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
