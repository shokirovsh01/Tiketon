"""Active credentials, ownership and admission codes shared by the ticket routes."""

import hmac
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Security
from fastapi.security import HTTPBearer
from pydantic import Field
from sqlalchemy import select

from .clients import client, request
from .db import Ticket, settings


@dataclass
class Principal:
    uid: int
    token: str
    profile: dict


async def identity(auth=Security(HTTPBearer(auto_error=False)), http=Depends(client)):
    # User Service also checks revocations. An unexpired JWT alone is insufficient.
    if auth:
        try:
            claims = jwt.decode(
                auth.credentials,
                settings.jwt_secret_key,
                algorithms=["HS256"],
                options={"require": ["exp", "sub"]},
            )
            uid = int(claims["sub"])
            if (
                0 < uid <= 2147483647
                and claims.get("type", "access") == "access"
                and claims.get("token_type", "access") == "access"
            ):
                token = "Bearer " + auth.credentials
                profile = await request(
                    http, "GET", f"{settings.user_service_url}/users/me", token
                )
                if profile.get("id") == uid:
                    return Principal(uid, token, profile)
        except (jwt.InvalidTokenError, ValueError, TypeError):
            pass
    raise HTTPException(401, "INVALID_TOKEN")


Identifier = Annotated[int, Field(ge=1, le=2147483647)]


def owned(uid):
    return select(Ticket).where(
        Ticket.user_id == uid, Ticket.status.in_(["confirmed", "cancelled", "used"])
    )


async def find_ticket(db, uid, ticket_id):
    query = owned(uid).where(Ticket.id == ticket_id)
    ticket = await db.scalar(query)
    if ticket is None:
        raise HTTPException(404, "TICKET_NOT_FOUND")
    return ticket


def pass_code(ticket):
    data = f"ticketon:entry:v1:{ticket.id}:{ticket.user_id}:{ticket.event_id}:{ticket.created_at}"
    signature = hmac.digest(
        (settings.ticket_qr_secret or settings.jwt_secret_key).encode(),
        data.encode(),
        "sha256",
    ).hex()
    return f"TK1.{ticket.id}.{signature}"


def require_admin(auth):
    if auth.profile.get("role") != "admin":
        raise HTTPException(403, "FORBIDDEN")
