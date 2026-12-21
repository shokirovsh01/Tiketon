from zoneinfo import ZoneInfo

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    ticketon_rank_url: str = "http://127.0.0.1:19481/rank"
    ticketon_ai_url: str = "http://127.0.0.1:19480/v1/chat/completions"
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
