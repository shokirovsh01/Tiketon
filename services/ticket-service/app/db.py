from datetime import datetime
from decimal import Decimal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import DateTime, ForeignKey, Index, Numeric, String, func, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str
    jwt_secret_key: str
    user_service_url: str = "http://localhost:8001"
    event_service_url: str = "http://localhost:8002"
    internal_api_key: str = Field(default="", pattern=r"^[!-~]*$", repr=False)
    smtp_host: str = ""
    smtp_port: int = 2525
    smtp_user: str = ""
    smtp_password: str = Field(default="", repr=False)
    smtp_gmail_account: str = ""
    ticket_qr_secret: str = Field(default="", repr=False)
    smtp_from: str = "tickets@example.com"


settings = Settings()
engine = create_async_engine(settings.database_url, pool_pre_ping=True)
sessions = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Ticket(Base):
    __tablename__ = "tickets"
    __table_args__ = (
        Index(
            "uq_active_seat",
            "event_id",
            "seat",
            unique=True,
            postgresql_where=text("status <> 'cancelled' AND seat IS NOT NULL"),
            sqlite_where=text("status <> 'cancelled' AND seat IS NOT NULL"),
        ),
    )
    seat: Mapped[str | None] = mapped_column(String(4))
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(index=True)
    event_id: Mapped[int]
    status: Mapped[str] = mapped_column(default="confirmed")
    currency: Mapped[str | None] = mapped_column(String(3))
    event_title: Mapped[str | None] = mapped_column(String(300))
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    idempotency_key: Mapped[str | None] = mapped_column(unique=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class MailAttempt(Base):
    """Delivery state only. No email addresses, credentials, QR values or PDFs."""
    __tablename__ = "ticket_mail_attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(ForeignKey("tickets.id"), index=True)
    state: Mapped[str] = mapped_column(String(16), default="sending")
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


async def get_db():
    async with sessions() as session:
        yield session

class Promo(Base):
    __tablename__ = "promos"
    code: Mapped[str] = mapped_column(String(24), primary_key=True)
    percent: Mapped[int]


class Alert(Base):
    __tablename__ = "ticket_alerts"
    user_id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(12), primary_key=True)
    email: Mapped[str] = mapped_column(String(320))
    lang: Mapped[str] = mapped_column(String(2))
    due: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    attempts: Mapped[int] = mapped_column(default=0)
