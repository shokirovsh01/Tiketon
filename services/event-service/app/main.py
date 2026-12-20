from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.routes import router
from app.core.errors import register_error_handlers
from app.db.session import engine
from app.services.cache import cache


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await cache.close()
    await engine.dispose()


app = FastAPI(title="Ticketon · Event Service", version="1.1.0", lifespan=lifespan)
register_error_handlers(app)
app.include_router(router)
