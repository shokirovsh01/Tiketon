from fastapi import FastAPI

from app.api.routes import router
from app.core.errors import register_error_handlers

app = FastAPI(title="Ticketon · Event Service", version="1.0.0")
register_error_handlers(app)
app.include_router(router)
