import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select

from .clients import mail_mode, send_confirmation
from .db import Alert, Ticket, sessions, settings


async def process(db, http, now):
    alert = await db.scalar(select(Alert).where(Alert.due <= now)
                            .order_by(Alert.due).limit(1).with_for_update(skip_locked=True))
    if not alert:
        return False
    alert.due = now + timedelta(minutes=2)
    try:
        res = await http.get(f"{settings.event_service_url}/events/{alert.event_id}")
        if res.status_code == 404:
            await db.delete(alert)
            return True
        res.raise_for_status()
        event = res.json()
        start = datetime.fromisoformat(event["date_time"])
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        return True
    reminder = alert.kind == "reminder"
    if start <= now or (reminder and not await db.scalar(select(Ticket.id).where(
        Ticket.event_id == alert.event_id, Ticket.user_id == alert.user_id,
        Ticket.status == "confirmed"))):
        await db.delete(alert)
        return True
    if reminder and start > now + timedelta(days=1):
        alert.due = start - timedelta(days=1)
        return True
    if not reminder and not event.get("available_tickets"):
        return True
    title = {
        "ru": ("Появились билеты", "Скоро начало"),
        "en": ("Tickets available", "Starting soon"),
        "tg": ("Чипта дастрас шуд", "Ба зудӣ оғоз мешавад"),
    }[alert.lang][int(reminder)]
    text = f"{event['title']}\n{event.get('venue_name','')}\n{start.astimezone(timezone(timedelta(hours=5))):%d.%m.%Y %H:%M} UTC+5"
    result = await send_confirmation(alert.email, 0, alert.event_id, 0, "",
                                      notice=("Ticketon · "+title, text))
    alert.attempts += 1
    if result in ("accepted","test") or alert.attempts >= 3:
        await db.delete(alert)
    else:
        alert.due = now + timedelta(minutes=15)
    return True


async def run():
    async with httpx.AsyncClient(timeout=4) as http:
        while True:
            try:
                if mail_mode() != "disabled":
                    for _ in range(30):
                        async with sessions.begin() as db:
                            if not await process(db, http, datetime.now(timezone.utc)):
                                break
            except Exception as exc:
                logging.warning("Alert check failed (%s)",type(exc).__name__)
            await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(app):
    from .monitoring import watch
    tasks = [asyncio.create_task(run()), asyncio.create_task(watch())]
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
        for task in tasks:
            with suppress(asyncio.CancelledError):
                await task
