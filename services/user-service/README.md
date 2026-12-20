# Ticketon — Student 1 / User Service

User Service: FastAPI + async SQLAlchemy 2 + PostgreSQL + Alembic + JWT HS256 + bcrypt.
Own database; only files under `services/user-service` are changed.

## Run with Docker (including Windows + Git Bash)

From the repository root, with Docker Desktop running:

```bash
cd services/user-service
cp -n .env.example .env
# Edit .env: use the same strong random JWT_SECRET_KEY as Ticket Service.
docker compose up --build -d
docker compose ps
```

Open **http://localhost:8001/** (login), or **http://localhost:8001/register/**.
Registering and logging in without an explicit `next` opens the profile directly.
Swagger: http://localhost:8001/docs. Readiness: http://localhost:8001/health.
The local database is started automatically; migrations run before the application.
The local development database credentials in Compose are not for production.
To stop: `docker compose down` (keeps database data).

## Run without Docker

Requires Python 3.12 and a running PostgreSQL database.

```bash
cd services/user-service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
# Set DATABASE_URL to a real separate PostgreSQL database.
# Set JWT_SECRET_KEY to the SAME strong random secret used by Ticket Service.
alembic upgrade head
uvicorn app.main:app --reload --port 8001
```

Windows PowerShell: `.venv\Scripts\Activate.ps1`, then `Copy-Item .env.example .env`.
Docker: `docker build -t ticketon-user .`; provide `DATABASE_URL` and `JWT_SECRET_KEY` when running it.

## Routes

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | /register | Register (email, password, optional name and phone) |
| POST | /login | Return access and refresh JWT |
| POST | /refresh | Renew JWT with JSON refresh_token |
| GET | /users/me | Authenticated profile |
| GET | /users/{id} | User lookup for Ticket Service, public contract 4.1 |
| PUT | /users/{id} | Edit own profile (admin may edit another) |
| GET | /health | Database readiness (503 when unavailable) |

All user lookup responses contain only id, email, first_name, last_name, phone and role.
User-facing error structure: `{"error":{"code":"...","message":"...","status":409}}`.
Registration defaults to attendee and never accepts an admin role. Password hashes are bcrypt;
JWT access claims have string sub, email, role, exp and type=access; refresh has type=refresh.
For API documentation visit `http://localhost:8001/docs`.

## Frontend

Static responsive Russian pages: `/login/`, `/register/`, `/profile/`.
Login stores **only the access token** in `sessionStorage.access_token`.
The default after login is `/profile/`. A safe `next` accepts only `/events/`, `/wallet/`,
`/wallet/?event_id=10` (positive numeric ID), or `/profile/`.
Tokens never appear in the URL.

To combine the services, place them under **one origin** with a reverse proxy:
route /login/, /register/, /profile/, /user-assets/, /users/, /login, /register and /refresh to
User Service, /wallet/, /tickets and /ui/event/ to Ticket Service, and /events/ to Event Service.
The reverse proxy belongs to the overall team integration and is not changed here.

### Verify login → buying a ticket

1. Open `/register/?next=%2Fwallet%2F%3Fevent_id%3D10` through the shared origin.
2. Register; the UI logs in and redirects to `/wallet/?event_id=10`.
3. Check `sessionStorage.access_token` in browser DevTools.
4. Ticket Service sends the JWT with `Authorization: Bearer ...`, calls User Service
   `GET /users/{id}`, and continues checkout.
5. Open `/profile/` and save updated contact information.

## Tests

```bash
python -m pytest -q
```

Isolated API tests use SQLite / aiosqlite by default. To run the same API
suite against a **disposable test PostgreSQL database**, set
`USER_TEST_DATABASE_URL` to its asyncpg URL. The fixture creates and removes a
unique isolated schema per test. Never point tests at a production database.

Tests cover registration, duplicates, bcrypt byte boundaries and hash storage,
login, JWT signature/expiry/type/claims, refresh, authorization, admin target edits,
profile validation, health, and static pages. A migration round-trip test uses
a temporary SQLite database.

### Optional real-browser smoke test

With the service running against a disposable local database:

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

The test creates a unique test account, registers, signs in, edits and reloads
the profile, verifies logout and unauthorized redirects, and checks mobile
layout. It leaves the test account in the local database.
