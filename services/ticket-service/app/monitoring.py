"""Persist service interruptions independently of the admin page."""

import asyncio
import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError

from .db import Incident, sessions, settings


async def record(db, service, healthy, now):
    current = await db.scalar(
        select(Incident).filter_by(service=service, ended=None).with_for_update()
    )
    if current and healthy:
        current.ended = now
    if not current and not healthy:
        db.add(Incident(service=service, started=now))


async def check(http, url):
    try:
        response = await http.get(url.rstrip("/") + "/health")
        return response.is_success and response.json() == {"status": "ok"}
    except (httpx.HTTPError, ValueError):
        return False


async def watch():
    offline_since = None
    async with httpx.AsyncClient(timeout=4) as http:
        while True:
            await asyncio.sleep(30)
            now = datetime.now(timezone.utc)
            user, event = await asyncio.gather(
                check(http, settings.user_service_url),
                check(http, settings.event_service_url),
            )
            try:
                async with sessions.begin() as db:
                    await db.execute(text("SELECT id FROM tickets LIMIT 1"))
                    if offline_since:
                        db.add(
                            Incident(service="ticket", started=offline_since, ended=now)
                        )
                    await record(db, "event", event, now)
                    await record(db, "user", user, now)
                offline_since = None
            except SQLAlchemyError as exc:
                offline_since = offline_since or now
                logging.warning(
                    "Monitoring database unavailable (%s)", type(exc).__name__
                )
