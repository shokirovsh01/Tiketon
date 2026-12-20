from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router
from app.core.errors import register_error_handlers
from app.db.session import engine
from app.services.cache import cache

WEB = Path(__file__).parent / "web"


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await cache.close()
    await engine.dispose()


app = FastAPI(title="Ticketon · Event Service", version="1.2.0", lifespan=lifespan)
register_error_handlers(app)
app.include_router(router)
app.mount("/event-assets", StaticFiles(directory=WEB), name="event-assets")


@app.get("/events/", include_in_schema=False)
async def playbill():
    return FileResponse(WEB / "index.html")
