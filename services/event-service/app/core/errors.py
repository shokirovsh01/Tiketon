import logging

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

MESSAGES = {
    "INVALID_TOKEN": "Войдите с действующим токеном",
    "FORBIDDEN": "Недостаточно прав",
    "INVALID_REQUEST": "Проверьте параметры запроса",
    "NOT_FOUND": "Ресурс не найден",
    "METHOD_NOT_ALLOWED": "Метод не поддерживается",
    "EVENT_NOT_FOUND": "Мероприятие не найдено",
    "VENUE_NOT_FOUND": "Площадка не найдена",
    "EVENT_SOLD_OUT": "На мероприятие не осталось свободных билетов",
    "TICKETS_LIMIT_EXCEEDED": "Нельзя вернуть больше билетов, чем было продано",
    "KEY_CONFLICT": "Ключ уже использован для другой операции",
    "DUPLICATE_DEPARTURE": "Это отправление уже есть в расписании",
    "EVENT_HAS_TICKETS": "Нельзя удалить мероприятие с проданными билетами",
    "VENUE_HAS_EVENTS": "Нельзя удалить площадку с мероприятиями",
    "CAPACITY_EXCEEDED": "Билетов больше, чем вмещает площадка",
    "TOTAL_BELOW_SOLD": "Общее число билетов меньше числа проданных",
    "SEAT_LAYOUT_LOCKED": "Нельзя менять схему зала после начала продаж",
    "SERVICE_UNAVAILABLE": "Сервис временно недоступен",
    "INTERNAL_ERROR": "Внутренняя ошибка сервиса",
}
FALLBACK_CODES = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}


class APIError(HTTPException):
    def __init__(self, status: int, code: str):
        super().__init__(status_code=status, detail=code)


def error_response(status: int, code: str, headers=None) -> JSONResponse:
    body = {"code": code, "message": MESSAGES[code], "status": status}
    return JSONResponse({"error": body}, status_code=status, headers=headers)


async def http_error(_, exc: StarletteHTTPException):
    code = exc.detail
    if code not in MESSAGES:
        code = FALLBACK_CODES.get(exc.status_code, "INVALID_REQUEST")
    return error_response(exc.status_code, code, exc.headers)


async def validation_error(_, __):
    return error_response(422, "INVALID_REQUEST")


async def database_error(_, exc):
    logger.error("Database request failed", exc_info=exc)
    return error_response(503, "SERVICE_UNAVAILABLE")


async def unexpected_error(_, __):
    return error_response(500, "INTERNAL_ERROR")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(StarletteHTTPException, http_error)
    app.add_exception_handler(RequestValidationError, validation_error)
    app.add_exception_handler(SQLAlchemyError, database_error)
    # asyncpg сообщает о недоступной БД обычным OSError.
    app.add_exception_handler(OSError, database_error)
    app.add_exception_handler(Exception, unexpected_error)
