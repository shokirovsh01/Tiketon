from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select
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
from app.models import User
from app.models.user import AdminAction, Favorite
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
    if user and user.blocked:
        raise HTTPException(403, "ACCOUNT_BLOCKED")
    if (user is None or user.email != claims["email"] or user.role != claims["role"]
            or user.session_version != claims.get("ver", 0)):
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
    if user.blocked:
        raise HTTPException(403, "ACCOUNT_BLOCKED")
    return TokenPair(
        access_token=make_token(user, "access"),
        refresh_token=make_token(user, "refresh"),
    )


@router.post("/refresh", response_model=TokenPair)
async def refresh(body: Refresh, db: Database):
    try:
        claims = decode_token(body.refresh_token, "refresh")
        user_id = int(claims["sub"])
    except (InvalidTokenError, ValueError, TypeError, OverflowError):
        raise HTTPException(status_code=401, detail="INVALID_TOKEN") from None
    user = await db.get(User, user_id)
    if user and user.blocked:
        raise HTTPException(403, "ACCOUNT_BLOCKED")
    if (user is None or user.email != claims["email"] or user.role != claims["role"]
            or user.session_version != claims.get("ver", 0)):
        raise HTTPException(status_code=401, detail="INVALID_TOKEN")
    return TokenPair(
        access_token=make_token(user, "access"),
        refresh_token=make_token(user, "refresh"),
    )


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
    if user.role == "admin":
        db.add(AdminAction(actor=str(user.id), action="user.edit", target=str(target.id)))
    await db.commit()
    await db.refresh(target)
    return target


Member = Annotated[User, Depends(current_user)]


def moderator(user: Member):
    if user.role != "admin":
        raise HTTPException(403, "FORBIDDEN")
    return user


Moderator = Annotated[User, Depends(moderator)]


class Look(BaseModel):
    avatar: int = Field(ge=0, le=5)
    cover: int = Field(ge=0, le=3)


@router.get("/users/me/preferences")
async def preferences(user: Member, db: Database):
    ids = await db.scalars(select(Favorite.event_id).filter_by(user_id=user.id))
    return {"avatar": user.avatar, "cover": user.cover, "favorites": sorted(ids)}


@router.put("/users/me/appearance")
async def appearance(body: Look, user: Member, db: Database):
    user.avatar, user.cover = body.avatar, body.cover
    await db.commit()
    return body


class FavoriteChange(BaseModel):
    event: int = Field(ge=1, le=MAX_USER_ID)
    enabled: bool


@router.put("/users/me/favorites")
async def favorite(body: FavoriteChange, user: Member, db: Database):
    await db.scalar(select(User.id).filter_by(id=user.id).with_for_update())
    key = {"user_id": user.id, "event_id": body.event}
    if body.enabled:
        if not await db.get(Favorite, key):
            count = await db.scalar(select(func.count()).select_from(Favorite).filter_by(user_id=user.id))
            if count >= 300:
                raise HTTPException(409, "INVALID_REQUEST")
            db.add(Favorite(**key))
    else:
        await db.execute(delete(Favorite).filter_by(**key))
    await db.commit()
    return body


@router.get("/users/admin/accounts")
async def accounts(db: Database, _: Moderator, q: str = Query("", max_length=120),
                   page: int = Query(1, ge=1, le=100000)):
    search = q.strip().lower()
    where = or_(*(func.lower(field).contains(search, autoescape=True)
                  for field in (User.email, User.first_name, User.last_name)))
    total = await db.scalar(select(func.count(User.id)).where(where))
    users = await db.scalars(select(User).where(where).order_by(User.id.desc()).offset((page - 1)*12).limit(12))
    return {"total": total, "page": page, "items": [
        {"id": u.id, "email": u.email, "role": u.role, "blocked": u.blocked,
         "name": " ".join(filter(None, [u.first_name, u.last_name]))}
        for u in users
    ]}


class Moderation(BaseModel):
    blocked: bool


@router.put("/users/admin/accounts/{uid}")
async def moderate(uid: int, body: Moderation, admin: Moderator, db: Database):
    target = await db.scalar(select(User).filter_by(id=uid).with_for_update()) if 0 < uid <= MAX_USER_ID else None
    if not target:
        raise HTTPException(404, "USER_NOT_FOUND")
    if target.role != "attendee" or target.id == admin.id:
        raise HTTPException(403, "FORBIDDEN")
    if target.blocked != body.blocked:
        target.blocked = body.blocked
        target.session_version += 1
        db.add(AdminAction(actor=str(admin.id), action="user.block" if body.blocked else "user.unblock",
                           target=str(uid)))
        await db.commit()
    return {"id": uid, "blocked": body.blocked}


@router.get("/users/admin/history")
async def history(db: Database, _: Moderator, before: int = Query(2147483647, ge=1, le=2147483647)):
    return (await db.scalars(select(AdminAction).where(AdminAction.id < before)
                             .order_by(AdminAction.id.desc()).limit(50))).all()
