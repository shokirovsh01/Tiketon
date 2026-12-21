from datetime import UTC, datetime, timedelta
from uuid import uuid4

import bcrypt
import jwt
from jwt import InvalidTokenError

from app.core.config import get_settings

MAX_USER_ID = 2_147_483_647  # PostgreSQL INTEGER primary key.


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("ascii")


def verify_password(password: str, hashed: str) -> bool:
    try:
        raw = password.encode("utf-8")
        # bcrypt 4.x silently truncates longer inputs to 72 bytes.
        return len(raw) <= 72 and bcrypt.checkpw(raw, hashed.encode("ascii"))
    except (ValueError, TypeError):
        return False


def make_token(user, token_type: str) -> str:
    settings = get_settings()
    duration = (
        timedelta(minutes=settings.access_token_expire_minutes)
        if token_type == "access"
        else timedelta(days=settings.refresh_token_expire_days)
    )
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "exp": datetime.now(UTC) + duration,
        "type": token_type,
        **({"jti": str(uuid4())} if token_type == "refresh" else {}),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm="HS256")


def decode_token(token: str, expected_type: str) -> dict:
    settings = get_settings()
    claims = jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=["HS256"],
        options={"require": ["exp", "sub", "email", "role", "type"]},
    )
    if expected_type == "refresh":
        from uuid import UUID

        try:
            jti = claims["jti"]
            if not isinstance(jti, str) or str(UUID(jti)) != jti:
                raise ValueError("Invalid refresh jti")
        except (KeyError, ValueError, TypeError) as exc:
            raise InvalidTokenError("Missing or invalid refresh jti") from exc
    subject = claims["sub"]
    if (
        claims["type"] != expected_type
        or not isinstance(subject, str)
        or not subject.isascii()
        or not subject.isdecimal()
        or len(subject) > 10
        or not 0 < int(subject) <= MAX_USER_ID
        or not isinstance(claims["email"], str)
        or not isinstance(claims["role"], str)
    ):
        raise InvalidTokenError("Invalid token claims")
    return claims
