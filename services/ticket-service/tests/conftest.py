import os

os.environ.update(
    DATABASE_URL="sqlite+aiosqlite://",
    JWT_SECRET_KEY="test" * 10,
    SMTP_HOST="",
    SMTP_GMAIL_ACCOUNT="",
    SMTP_USER="",
    SMTP_PASSWORD="",
    INTERNAL_API_KEY="",
)
