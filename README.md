# Ticketon

Учебная система продажи билетов: три сервиса на FastAPI, у каждого своя PostgreSQL.

| Сервис | Папка | Порт | Отвечает за |
|---|---|---|---|
| User Service | `services/user-service` | 8001 | регистрация, вход, JWT, профиль |
| Event Service | `services/event-service` | 8002 | афиша, площадки, остаток билетов |
| Ticket Service | `services/ticket-service` | 8003 | покупка и отмена, выбор места в 3D |

## Запуск

Нужен Docker. Из корня репозитория:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Когда сервисы запустятся, в другом окне добавьте тестовые мероприятия:

```powershell
docker compose exec event-service python -m app.seed
```

Сайт: **http://localhost:8080**. Swagger каждого сервиса: http://localhost:8001/docs, http://localhost:8002/docs, http://localhost:8003/docs.

Остановить: `docker compose down`. Данные сохранятся. Чтобы удалить и данные, добавьте `-v`. Базы очищайте только вместе: Event Service помнит номера билетов Ticket Service.

## Проверка покупки

1. Откройте афишу и выберите «Джазовые ночи».
2. Нажмите «Выбрать место», зарегистрируйтесь. Сайт вернёт вас к 3D-залу.
3. Выберите кресло и купите билет. Он появится в «Моих билетах», там же его можно отменить.

## Администратор

Создавать мероприятия может пользователь с ролью `admin`. Зарегистрируйтесь и назначьте роль в базе, затем войдите заново:

```powershell
docker compose exec user-db psql -U user -d users_db -c "UPDATE users SET role='admin' WHERE email='you@example.com'"
```

## Зачем прокси

Страницы трёх сервисов ссылаются друг на друга и передают вход через `sessionStorage`, поэтому должны открываться с одного адреса. Это делает nginx (`proxy/nginx.conf`). Он только раздаёт запросы по сервисам и не заменяет API Gateway: JWT проверяет каждый сервис сам, а порты 8001–8003 доступны напрямую, как требует ТЗ.

Прокси не пропускает `PATCH /events/{id}/tickets`: остаток меняет только Ticket Service по внутренней сети. Порт 8002 этот запрос по-прежнему принимает с любым действующим токеном, пока команда не включит `INTERNAL_API_KEY`.
