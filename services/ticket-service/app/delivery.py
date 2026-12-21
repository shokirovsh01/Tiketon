"""Bound mail volume and make the most recent SMTP result visible to the buyer."""

from datetime import datetime, timedelta, timezone
from math import ceil

from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from .clients import mail_mode
from .db import Gift, MailAttempt, Ticket

COOLDOWN = 60
MAX_PER_TICKET = 4
MAX_PER_USER = 12
MAX_PER_DAY = 150


def seconds_since(attempt):
    at = attempt.requested_at.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - at).total_seconds()


async def latest(db, ticket_id):
    return await db.scalar(
        select(MailAttempt).where(
            MailAttempt.ticket_id == ticket_id,
            ~select(Gift.ticket_id).where(
                Gift.ticket_id == ticket_id,
                Gift.redeemed.is_not(None),
                Gift.redeemed > MailAttempt.requested_at,
            ).exists(),
        )
        .order_by(MailAttempt.id.desc()).limit(1)
    )


async def delivery_status(db, ticket):
    if mail_mode() == "disabled":
        return {"state": "disabled", "retry_after": 0}
    last = await latest(db, ticket.id)
    if not last:
        return {"state": "available", "retry_after": 0}
    age = seconds_since(last)
    state = last.state
    if state == "sending" and age >= COOLDOWN:
        # A server restart can leave the handoff result unknown.
        state = "unknown"
    return {"state": state, "retry_after": max(0, ceil(COOLDOWN - age))}


async def claim(db, ticket):
    # Serialize the short quota check across workers, never the SMTP call itself.
    if db.get_bind().dialect.name == "postgresql":
        await db.execute(text("SELECT pg_advisory_xact_lock(81477029)"))
    status = await db.scalar(
        select(Ticket.status).where(Ticket.id == ticket.id, Ticket.user_id == ticket.user_id).with_for_update()
    )
    if status != "confirmed":
        return None
    recent = await latest(db, ticket.id)
    if recent and seconds_since(recent) < COOLDOWN:
        return None
    now = datetime.now(timezone.utc)
    attempts = select(func.count(MailAttempt.id)).where(
        MailAttempt.requested_at >= now - timedelta(days=1)
    )
    if await db.scalar(attempts.where(MailAttempt.ticket_id == ticket.id)) >= MAX_PER_TICKET:
        return None
    if await db.scalar(attempts.join(Ticket).where(
        Ticket.user_id == ticket.user_id,
        MailAttempt.requested_at >= now - timedelta(hours=1),
    )) >= MAX_PER_USER:
        return None
    if await db.scalar(attempts) >= MAX_PER_DAY:
        return None
    attempt = MailAttempt(ticket_id=ticket.id, requested_at=now)
    db.add(attempt)
    await db.flush()
    attempt_id = attempt.id
    await db.commit()
    return attempt_id


async def finish_attempt(bind, attempt_id, result):
    async with AsyncSession(bind) as db:
        await db.execute(
            update(MailAttempt).where(MailAttempt.id == attempt_id).values(state=result)
        )
        await db.commit()
