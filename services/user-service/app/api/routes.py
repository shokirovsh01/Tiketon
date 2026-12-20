from fastapi import APIRouter, Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_token, hash_password, make_token, verify_password
from app.db.session import get_db
from app.models import User
from app.schemas.user import Login, ProfileUpdate, PublicUser, Refresh, Registration, TokenPair

router = APIRouter()
bearer = HTTPBearer(auto_error=False)


async def current_user(
    auth: HTTPAuthorizationCredentials | None = Security(bearer),
    db: AsyncSession = Depends(get_db),
) -> User:
    if auth is None:
        raise HTTPException(status_code=401, detail="INVALID_TOKEN")
    try:
        claims = decode_token(auth.credentials, "access")
        user_id = int(claims["sub"])
    except (InvalidTokenError, ValueError, TypeError):
        raise HTTPException(status_code=401, detail="INVALID_TOKEN") from None
    user = await db.get(User, user_id)
    if user is None or user.email != claims["email"] or user.role != claims["role"]:
        raise HTTPException(status_code=401, detail="INVALID_TOKEN")
    return user


@router.post("/register", response_model=PublicUser, status_code=status.HTTP_201_CREATED)
async def register(body: Registration, db: AsyncSession = Depends(get_db)):
    email = str(body.email).lower()
    user = User(
        email=email, hashed_password=hash_password(body.password),
        first_name=body.first_name, last_name=body.last_name, phone=body.phone,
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
async def login(body: Login, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(User.email == str(body.email).lower()))
    if user is None or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="INVALID_CREDENTIALS")
    return TokenPair(access_token=make_token(user, "access"), refresh_token=make_token(user, "refresh"))


@router.post("/refresh", response_model=TokenPair)
async def refresh(body: Refresh, db: AsyncSession = Depends(get_db)):
    try:
        claims = decode_token(body.refresh_token, "refresh")
    except (InvalidTokenError, ValueError, TypeError):
        raise HTTPException(status_code=401, detail="INVALID_TOKEN") from None
    user_id = int(claims["sub"])
    user = await db.get(User, user_id)
    if user is None or user.email != claims["email"] or user.role != claims["role"]:
        raise HTTPException(status_code=401, detail="INVALID_TOKEN")
    return TokenPair(access_token=make_token(user, "access"), refresh_token=make_token(user, "refresh"))


@router.get("/users/me", response_model=PublicUser)
async def me(user: User = Depends(current_user)):
    return user


@router.get("/users/{id}", response_model=PublicUser)
async def user_by_id(id: int, db: AsyncSession = Depends(get_db), _: User = Depends(current_user)):
    user = await db.get(User, id) if id > 0 else None
    if user is None:
        raise HTTPException(status_code=404, detail="USER_NOT_FOUND")
    return user


@router.put("/users/{id}", response_model=PublicUser)
async def update_user(id: int, body: ProfileUpdate, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if user.id != id and user.role != "admin":
        raise HTTPException(status_code=403, detail="FORBIDDEN")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(user, key, value)
    await db.commit()
    await db.refresh(user)
    return user
