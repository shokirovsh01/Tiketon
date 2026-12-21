from datetime import UTC, datetime
from hashlib import sha256
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.core.security import (
    MAX_USER_ID,
    decode_token,
    hash_password,
    make_token,
    verify_password,
)
from app.db.session import get_db
from app.models import RevokedRefreshToken, User
from app.schemas.user import (
    Login,
    ProfileUpdate,
    PublicUser,
    Refresh,
    Registration,
    TokenPair,
)

router = APIRouter()
bearer = HTTPBearer(auto_error=False)
Database = Annotated[AsyncSession, Depends(get_db)]
BearerAuth = Annotated[HTTPAuthorizationCredentials | None, Security(bearer)]


async def current_user(
    auth: BearerAuth,
    db: Database,
) -> User:
    if auth is None:
        raise HTTPException(status_code=401, detail="INVALID_TOKEN")
    try:
        claims = decode_token(auth.credentials, "access")
        user_id = int(claims["sub"])
    except (InvalidTokenError, ValueError, TypeError, OverflowError):
        raise HTTPException(status_code=401, detail="INVALID_TOKEN") from None
    user = await db.get(User, user_id)
    if user is None or user.email != claims["email"] or user.role != claims["role"]:
        raise HTTPException(status_code=401, detail="INVALID_TOKEN")
    return user


@router.post(
    "/register", response_model=PublicUser, status_code=status.HTTP_201_CREATED
)
async def register(body: Registration, db: Database):
    email = str(body.email).lower()
    user = User(
        email=email,
        hashed_password=await run_in_threadpool(hash_password, body.password),
        first_name=body.first_name,
        last_name=body.last_name,
        phone=body.phone,
        role="attendee",
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="EMAIL_ALREADY_EXISTS") from None
    await db.refresh(user)
    return user


@router.post("/login", response_model=TokenPair)
async def login(body: Login, db: Database):
    user = await db.scalar(select(User).where(User.email == str(body.email).lower()))
    if user is None or not await run_in_threadpool(
        verify_password, body.password, user.hashed_password
    ):
        raise HTTPException(status_code=401, detail="INVALID_CREDENTIALS")
    return TokenPair(
        access_token=make_token(user, "access"),
        refresh_token=make_token(user, "refresh"),
    )


async def consume_refresh_token(token: str, db: AsyncSession) -> User:
    """Validate, blacklist, and consume a refresh JWT exactly once."""
    try:
        claims = decode_token(token, "refresh")
        user_id = int(claims["sub"])
    except (InvalidTokenError, ValueError, TypeError, OverflowError):
        raise HTTPException(status_code=401, detail="INVALID_TOKEN") from None

    user = await db.get(User, user_id)
    if user is None or user.email != claims["email"] or user.role != claims["role"]:
        raise HTTPException(status_code=401, detail="INVALID_TOKEN")

    # Store only a digest of the jti, not the bearer token itself.
    digest = sha256(claims["jti"].encode("ascii")).hexdigest()
    db.add(
        RevokedRefreshToken(
            jti_hash=digest,
            user_id=user_id,
            expires_at=datetime.fromtimestamp(claims["exp"], tz=UTC),
        )
    )
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        # Unique PK also prevents two concurrent refresh requests from succeeding.
        raise HTTPException(status_code=401, detail="INVALID_TOKEN") from None
    return user


@router.post("/refresh", response_model=TokenPair)
async def refresh(body: Refresh, db: Database):
    user = await consume_refresh_token(body.refresh_token, db)
    return TokenPair(
        access_token=make_token(user, "access"),
        refresh_token=make_token(user, "refresh"),
    )


@router.post("/logout")
async def logout(body: Refresh, db: Database):
    """Revoke a refresh token early (access tokens expire normally)."""
    await consume_refresh_token(body.refresh_token, db)
    return {"status": "ok"}


@router.get("/users/me", response_model=PublicUser)
async def me(user: Annotated[User, Depends(current_user)]):
    return user


@router.get("/users/{id}", response_model=PublicUser)
async def user_by_id(id: int, db: Database, _: Annotated[User, Depends(current_user)]):
    user = await db.get(User, id) if 0 < id <= MAX_USER_ID else None
    if user is None:
        raise HTTPException(status_code=404, detail="USER_NOT_FOUND")
    return user


@router.put("/users/{id}", response_model=PublicUser)
async def update_user(
    id: int,
    body: ProfileUpdate,
    user: Annotated[User, Depends(current_user)],
    db: Database,
):
    if user.id != id and user.role != "admin":
        raise HTTPException(status_code=403, detail="FORBIDDEN")
    target = (
        user
        if user.id == id
        else (await db.get(User, id) if 0 < id <= MAX_USER_ID else None)
    )
    if target is None:
        raise HTTPException(status_code=404, detail="USER_NOT_FOUND")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(target, key, value)
    await db.commit()
    await db.refresh(target)
    return target
