import secrets

import jwt
from fastapi import Depends, Header, Security
from fastapi.security import HTTPBearer

from app.core.config import settings
from app.core.errors import APIError

bearer = HTTPBearer(auto_error=False)


def current_claims(auth=Security(bearer)) -> dict:
    """Проверяет access-токен, выпущенный User Service (раздел 4.4 ТЗ)."""
    if auth is None:
        raise APIError(401, "INVALID_TOKEN")
    try:
        claims = jwt.decode(
            auth.credentials,
            settings.jwt_secret_key,
            algorithms=["HS256"],
            options={"require": ["exp", "sub"]},
        )
    except jwt.InvalidTokenError as exc:
        raise APIError(401, "INVALID_TOKEN") from exc
    # В контракте поля type нет, но User Service помечает им refresh-токены.
    if claims.get("type", "access") != "access":
        raise APIError(401, "INVALID_TOKEN")
    return claims


def require_admin(claims: dict = Depends(current_claims)) -> dict:
    if claims.get("role") != "admin":
        raise APIError(403, "FORBIDDEN")
    return claims


def require_inventory_access(
    _: dict = Depends(current_claims),
    internal_key: str | None = Header(None, alias="X-Internal-Key"),
) -> None:
    expected = settings.internal_api_key
    if expected and not secrets.compare_digest(
        (internal_key or "").encode(), expected.encode()
    ):
        raise APIError(403, "FORBIDDEN")
