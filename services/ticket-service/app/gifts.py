"""One-time transfers. Ticket locks serialize redemption, revocation, refunds and check-in."""

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from .access import Identifier, Principal, find_ticket, identity
from .clients import client, request
from .db import Alert, Gift, Ticket, get_db, settings

router = APIRouter(prefix="/tickets", tags=["gifts"])
DB = Annotated[AsyncSession, Depends(get_db)]
Auth = Annotated[Principal, Depends(identity)]
HTTP = Annotated[httpx.AsyncClient, Depends(client)]


def now():
    return datetime.now(timezone.utc)


def unavailable():
    return HTTPException(409, "GIFT_INVALID")


async def locked(db, tid, owner=None):
    q = select(Ticket).where(Ticket.id == tid)
    if owner is not None:
        q = q.where(Ticket.user_id == owner)
    ticket = await db.scalar(q.with_for_update())
    if not ticket or ticket.status != "confirmed":
        raise unavailable()
    gift = await db.get(Gift, tid)
    if gift and gift.redeemed:
        raise unavailable()
    return ticket, gift


async def event_start(ticket, auth, http):
    event = await request(
        http,
        "GET",
        f"{settings.event_service_url}/events/{ticket.event_id}",
        auth.token,
    )
    try:
        start = datetime.fromisoformat(event["date_time"])
        if start <= now():
            raise unavailable()
        return start.astimezone(timezone.utc)
    except (TypeError, ValueError, KeyError, OverflowError):
        raise unavailable() from None


@router.get("/{id}/gift")
async def gift_state(id: Identifier, auth: Auth, db: DB):
    await find_ticket(db, auth.uid, id)
    gift = await db.get(Gift, id)
    active = bool(
        gift and gift.digest and gift.expires.replace(tzinfo=timezone.utc) > now()
    )
    return {"active": active, "received": bool(gift and gift.redeemed)}


@router.post("/{id}/gift")
async def issue(id: Identifier, auth: Auth, db: DB, http: HTTP):
    ticket, gift = await locked(db, id, auth.uid)
    start = await event_start(ticket, auth, http)
    token = secrets.token_urlsafe(32)
    if not gift:
        gift = Gift(ticket_id=id)
        db.add(gift)
    gift.digest = hashlib.sha256(token.encode()).hexdigest()
    gift.expires = min(start, now() + timedelta(hours=48))
    await db.commit()
    return JSONResponse(
        {"token": token, "expires": gift.expires.isoformat()},
        headers={"Cache-Control": "private, no-store"},
    )


@router.delete("/{id}/gift")
async def revoke(id: Identifier, auth: Auth, db: DB):
    _, gift = await locked(db, id, auth.uid)
    if gift:
        await db.delete(gift)
        await db.commit()
    return {"active": False}


class Redemption(BaseModel):
    token: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$")


@router.post("/me/redeem")
async def redeem(body: Redemption, auth: Auth, db: DB, http: HTTP):
    digest = hashlib.sha256(body.token.encode()).hexdigest()
    tid = await db.scalar(select(Gift.ticket_id).where(Gift.digest == digest))
    if not tid:
        raise unavailable()
    ticket, gift = await locked(db, tid)
    if (
        not gift
        or gift.digest != digest
        or gift.expires.replace(tzinfo=timezone.utc) <= now()
    ):
        raise unavailable()
    if ticket.user_id == auth.uid:
        raise HTTPException(409, "GIFT_SELF")
    await event_start(ticket, auth, http)
    if gift.expires.replace(tzinfo=timezone.utc) <= now():
        raise unavailable()
    old = ticket.user_id
    ticket.user_id = auth.uid
    gift.redeemed, gift.digest = now(), None
    # Admission signatures include the owner. A ticket can only be transferred once.
    if not await db.scalar(
        select(Ticket.id).where(
            Ticket.user_id == old,
            Ticket.event_id == ticket.event_id,
            Ticket.status == "confirmed",
            Ticket.id != tid,
        )
    ):
        await db.execute(
            delete(Alert).filter_by(
                user_id=old, event_id=ticket.event_id, kind="reminder"
            )
        )
    await db.execute(
        delete(Alert).filter_by(user_id=auth.uid, event_id=ticket.event_id, kind="wait")
    )
    await db.commit()
    return {"id": tid}
