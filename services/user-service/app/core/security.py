from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from jwt import InvalidTokenError

from app.core.config import get_settings


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("ascii")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("ascii"))
    except (ValueError, TypeError):
        return False


def make_token(user, token_type: str) -> str:
    settings = get_settings()
    duration = (timedelta(minutes=settings.access_token_expire_minutes) if token_type == "access"
                else timedelta(days=settings.refresh_token_expire_days))
    payload = {
        "sub": str(user.id), "email": user.email, "role": user.role,
        "exp": datetime.now(timezone.utc) + duration, "type": token_type,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm="HS256")


def decode_token(token: str, expected_type: str) -> dict:
    settings = get_settings()
    claims = jwt.decode(
        token, settings.jwt_secret_key, algorithms=["HS256"],
        options={"require": ["exp", "sub", "email", "role", "type"]},
    )
    if claims.get("type") != expected_type or not str(claims["sub"]).isdigit():
        raise InvalidTokenError("Invalid token type or subject")
    return claims
