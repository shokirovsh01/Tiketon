import asyncio

from alembic import context

from app.db.session import engine
from app.models import Base


def run(connection=None):
    context.configure(
        connection=connection,
        url=engine.url if connection is None else None,
        target_metadata=Base.metadata,
    )
    with context.begin_transaction():
        context.run_migrations()


async def online():
    async with engine.begin() as conn:
        await conn.run_sync(run)
    await engine.dispose()


if context.is_offline_mode():
    run()
else:
    asyncio.run(online())
