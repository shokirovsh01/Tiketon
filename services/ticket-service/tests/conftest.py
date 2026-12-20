import os

os.environ.update(
    DATABASE_URL="sqlite+aiosqlite://",
    JWT_SECRET_KEY="test" * 10,
    SMTP_HOST="",
    INTERNAL_API_KEY="",
)
