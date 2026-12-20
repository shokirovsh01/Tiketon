from zoneinfo import ZoneInfo

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret_key: str = Field(min_length=32)
    # Пусто: PATCH остатка доступен с любым действующим access-токеном.
    internal_api_key: str = ""
    # Пусто: поиск работает без кэша.
    redis_url: str = ""
    cache_ttl_seconds: int = Field(60, ge=1)
    # Границы суток для фильтров date, date_from и date_to.
    app_timezone: str = "Asia/Dushanbe"

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.app_timezone)


settings = Settings()
