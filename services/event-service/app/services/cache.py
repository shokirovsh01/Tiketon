import hashlib
import logging

from redis.asyncio import Redis
from redis.asyncio.retry import Retry
from redis.backoff import NoBackoff
from redis.exceptions import RedisError

from app.core.config import settings
from app.schemas import EventFilters

logger = logging.getLogger(__name__)

PREFIX = "event-service:search:v2"
VERSION_KEY = f"{PREFIX}:version"


class SearchCache:
    """Кэш ответов GET /events.

    Номер версии входит в каждый ключ, поэтому сброс кэша — это увеличение
    версии, а старые записи удаляются сами по TTL. Сбой Redis не ломает поиск:
    запрос просто выполняется в базе.
    """

    def __init__(self, redis: Redis | None, ttl: int):
        self.redis = redis
        self.ttl = ttl

    async def key(self, filters: EventFilters) -> str | None:
        """Ключ для фильтров. None, если кэш выключен или недоступен.

        Ключ нужно получить до чтения из базы: если данные изменятся во время
        запроса, устаревший ответ останется под старой версией.
        """
        if self.redis is None:
            return None
        try:
            version = await self.redis.get(VERSION_KEY)
        except (RedisError, OSError) as exc:
            logger.warning("Search cache is unavailable: %s", exc)
            return None
        if filters.city:
            filters = filters.model_copy(update={"city": filters.city.lower()})
        digest = hashlib.sha256(filters.model_dump_json().encode()).hexdigest()
        return f"{PREFIX}:{int(version or 0)}:{digest}"

    async def get(self, key: str | None) -> bytes | None:
        if key is None:
            return None
        try:
            return await self.redis.get(key)
        except (RedisError, OSError) as exc:
            logger.warning("Search cache read failed: %s", exc)
            return None

    async def set(self, key: str | None, body: bytes) -> None:
        if key is None:
            return
        try:
            await self.redis.set(key, body, ex=self.ttl)
        except (RedisError, OSError) as exc:
            logger.warning("Search cache write failed: %s", exc)

    async def invalidate(self) -> None:
        if self.redis is None:
            return
        try:
            await self.redis.incr(VERSION_KEY)
        except (RedisError, OSError) as exc:
            logger.warning("Search cache reset failed: %s", exc)

    async def close(self) -> None:
        if self.redis is not None:
            await self.redis.aclose()


def create_cache(url: str, ttl: int) -> SearchCache:
    if not url:
        return SearchCache(None, ttl)
    # Короткий таймаут без повторов: медленный Redis не должен тормозить поиск.
    redis = Redis.from_url(
        url,
        socket_timeout=0.3,
        socket_connect_timeout=0.3,
        retry=Retry(NoBackoff(), 0),
    )
    return SearchCache(redis, ttl)


cache = create_cache(settings.redis_url, settings.cache_ttl_seconds)


def get_cache() -> SearchCache:
    return cache
