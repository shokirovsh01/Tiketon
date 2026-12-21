from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.routes import router
from app.db.session import get_db
from app.models import User

app = FastAPI(title="Ticketon · User Service", version="1.0.0")

MESSAGES = {
    "ACCOUNT_BLOCKED": "Аккаунт заблокирован. Свяжитесь с администратором.",
    "EMAIL_ALREADY_EXISTS": "Этот email уже зарегистрирован",
    "INVALID_CREDENTIALS": "Неверный email или пароль",
    "INVALID_TOKEN": "Войдите с действующим токеном",
    "USER_NOT_FOUND": "Пользователь не найден",
    "FORBIDDEN": "Недостаточно прав",
    "INVALID_REQUEST": "Проверьте введённые данные",
    "SERVICE_UNAVAILABLE": "Сервис временно недоступен",
}


def error_response(code: str, status: int):
    return JSONResponse(
        status_code=status,
        content={
            "error": {
                "code": code,
                "message": MESSAGES.get(code, "Ошибка запроса"),
                "status": status,
            }
        },
    )


@app.exception_handler(StarletteHTTPException)
async def http_error(_, exc: StarletteHTTPException):
    code = (
        exc.detail
        if isinstance(exc.detail, str) and exc.detail in MESSAGES
        else "INVALID_REQUEST"
    )
    return error_response(code, exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(_, __):
    return error_response("INVALID_REQUEST", 422)


@app.exception_handler(SQLAlchemyError)
async def database_error(_, __):
    return error_response("SERVICE_UNAVAILABLE", 503)


app.include_router(router)
WEB = Path(__file__).parent / "web"
app.mount("/user-assets", StaticFiles(directory=WEB), name="user-assets")
for name in ("login", "register", "profile"):
    app.mount(f"/{name}", StaticFiles(directory=WEB / name, html=True), name=name)


@app.get("/", include_in_schema=False)
async def home():
    return RedirectResponse("/login/")


@app.get("/health")
async def health(db: Annotated[AsyncSession, Depends(get_db)]):
    # Check the actual migrated table, not just whether the API process runs.
    await db.execute(select(User.id).limit(1))
    return {"status": "ok"}
