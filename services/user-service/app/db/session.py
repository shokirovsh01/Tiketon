from asyncpg import PostgresError
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


engine = create_async_engine(get_settings().database_url, pool_pre_ping=True)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_db():
    async with SessionLocal() as session:
        try:
            yield session
        except (OSError, PostgresError) as exc:
            # Driver connection failures may occur before SQLAlchemy wraps them.
            raise HTTPException(status_code=503, detail="SERVICE_UNAVAILABLE") from exc
