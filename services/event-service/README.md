# Ticketon · Event Service

Часть студента 2. Хранит площадки и мероприятия, ищет мероприятия и управляет остатком билетов.
Python 3.12, FastAPI, SQLAlchemy async, PostgreSQL, Alembic, Redis. Порт 8002.
Реализованы этапы 1 и 2 ТЗ.

Все команды выполняются из `services/event-service`.

## Запуск

Скопируйте `.env.example` в `.env` и укажите общий для команды `JWT_SECRET_KEY` (не короче 32 символов).

```powershell
docker compose up --build
docker compose exec event-service python -m app.seed
```

Swagger: http://localhost:8002/docs. Без Docker, в активированном окружении Python 3.12:

```powershell
python -m pip install -r requirements-dev.txt
docker compose up -d event-db event-redis
python -m alembic upgrade head
python -m app.seed
python -m uvicorn app.main:app --port 8002
```

`app.seed` заполняет только пустую базу, повторный запуск ничего не меняет.

## API

| Метод | Путь | Доступ |
|---|---|---|
| GET | `/events`, `/events/{id}`, `/venues`, `/venues/{id}` | без токена |
| POST, PUT, DELETE | `/events`, `/venues` | JWT с `role=admin` |
| PATCH | `/events/{id}/tickets` | любой access-токен, см. «Защита PATCH» |
| GET | `/health` | без токена |

**Поиск** `GET /events`: `city` и `category` без учёта регистра, `date` (один день) или `date_from`/`date_to` в формате `ГГГГ-ММ-ДД`. Сутки считаются по `APP_TIMEZONE`. Пагинация `page` (с 1) и `size` (до 100). Ответ: `{"items": [...], "total": 8, "page": 1, "size": 20}`, сортировка по дате.

**Мероприятие** возвращается по контракту 4.2: `price` числом, `date_time` в UTC. При создании и обновлении передаются `venue_id`, `title`, `category`, `date_time` с часовым поясом, `total_tickets`, `price`, `currency` (по умолчанию `TJS`). `available_tickets` напрямую не задаётся: при изменении `total_tickets` число проданных билетов сохраняется.

**Ошибки** имеют единый формат из раздела 3.6, включая 404, 405, 422 и 500.

## Кэш поиска

Ответы `GET /events` хранятся в Redis 60 секунд (`CACHE_TTL_SECONDS`). Повторный такой же поиск не обращается к базе. Заголовок ответа `X-Cache` показывает `HIT` или `MISS`, без Redis его нет.

- Создание, изменение и удаление мероприятия, а также изменение площадки сбрасывают кэш сразу.
- Покупка и возврат билета кэш **не** сбрасывают, иначе при активных продажах он был бы бесполезен. Поэтому `available_tickets` в результатах поиска может отставать до 60 секунд. `GET /events/{id}` и `PATCH` всегда работают с базой, так что лишний билет продать нельзя.
- Если Redis недоступен или `REDIS_URL` пуст, поиск выполняется в базе. Если Redis пропал в момент сброса, старые результаты живут не дольше TTL.

## Изменение остатка

`PATCH /events/{id}/tickets` вызывает Ticket Service. Тело `{"delta": -1}` резервирует билет, `{"delta": 1}` возвращает.

| Ответ | Когда |
|---|---|
| 200 и мероприятие | остаток изменён либо операция с этим ключом уже была применена |
| 404 `EVENT_NOT_FOUND` | мероприятия нет |
| 409 `EVENT_SOLD_OUT` | свободных билетов нет |
| 409 `TICKETS_LIMIT_EXCEEDED` | возвращают больше, чем продано |
| 409 `KEY_CONFLICT` | ключ использован для другого мероприятия или другой операции |

Остаток меняется одним `UPDATE` с проверкой границ `0..total_tickets`, те же границы защищены `CHECK` в базе.

Необязательный заголовок `Idempotency-Key` записывается в таблицу `inventory_operations` в одной транзакции с остатком. Ключ есть в журнале только у применённых операций. Так можно сверить зависшую операцию Ticket Service (`python -m app.reconcile`):

```sql
SELECT * FROM inventory_operations WHERE key = 'ticket-42-reserving';
```

Строка есть — `applied`. Строки нет и запрос точно завершился — `rejected`.

Ключи строятся из номера билета. Если очистить базу Ticket Service, номера начнутся заново и совпадут со старыми ключами. Поэтому в разработке очищайте обе базы вместе.

### Защита PATCH

Ticket Service передаёт только JWT покупателя, поэтому сейчас изменить остаток может любой вошедший пользователь. Если задать `INTERNAL_API_KEY`, дополнительно потребуется заголовок `X-Internal-Key` с тем же значением. Включайте вместе с поддержкой этого заголовка в Ticket Service, иначе покупки начнут получать 403.

## Тесты

```powershell
python -m pytest -q
```

По умолчанию используется SQLite в памяти, тесты параллельных покупок пропускаются. Для полного набора укажите отдельную PostgreSQL. Имя базы должно содержать `test`, её таблицы удаляются:

```powershell
$env:EVENT_TEST_DB = "postgresql+asyncpg://event:event@localhost:5433/events_test"
```

Тесты кэша по умолчанию работают с заменой Redis в памяти. Чтобы проверить настоящий сервер, задайте `$env:EVENT_TEST_REDIS = "redis://localhost:6380/0"`. Тесты пишут только под своим случайным префиксом.

## Согласовать с командой

1. Защита PATCH заголовком `X-Internal-Key`.
2. Формат пагинации и пути `/venues`: в ТЗ они не описаны.
3. Поля `seat_layout` и `blocked_seats`, которые предлагает Ticket Service. Сейчас не возвращаются.
