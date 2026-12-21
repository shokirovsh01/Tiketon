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

For standalone User Service, open
**http://localhost:8001/login/?next=%2Fprofile%2F** or
**http://localhost:8001/register/?next=%2Fprofile%2F** to reach the profile.
The regular login (/login/) redirects to /events/, which belongs to Event Service
and is available through the shared reverse proxy, not this standalone server.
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
| POST | /refresh | Rotate single-use refresh token; reject replay with 401 |
| POST | /logout | Revoke the supplied refresh token; JSON refresh_token |
| GET | /users/me | Authenticated profile |
| GET | /users/{id} | User lookup for Ticket Service, public contract 4.1 |
| PUT | /users/{id} | Edit own profile (admin may edit another) |
| GET | /health | Database readiness (503 when unavailable) |

All user lookup responses contain only id, email, first_name, last_name, phone and role.
User-facing error structure: `{"error":{"code":"...","message":"...","status":409}}`.
Registration defaults to attendee and never accepts an admin role. Password hashes are bcrypt;
JWT access claims have string sub, email, role, exp and type=access; refresh has type=refresh and unique UUID jti.
The revoked_refresh_tokens PostgreSQL table stores SHA-256 digests of consumed/invalidated refresh jtis, not raw tokens. Each refresh token is single-use; replay after rotation or logout returns 401 even with concurrent requests. Existing refresh JWTs without jti are invalid after this migration; sign in again. To purge expired blacklist entries (safe only after expiry), execute DELETE FROM revoked_refresh_tokens WHERE expires_at < now() periodically. The access JWT remains valid until its normal expiry after logout. The public frontend deliberately does not persist refresh tokens, so API clients using refresh are responsible for discarding them and using the newly returned token.
For API documentation visit `http://localhost:8001/docs`.

## Frontend

Static responsive Russian pages: `/login/`, `/register/`, `/profile/`.
Login stores **only the access token** in `sessionStorage.access_token`.
The default after login is `/events/`. A safe `next` accepts only `/events/`, `/wallet/`,
`/wallet/?event_id=1` (positive numeric ID), or `/profile/`.
Missing or invalid `next` falls back to `/events/`. The same `next` is preserved
between login and registration pages. The refresh token is not stored by the UI;
tokens never appear in the URL, cookies, or localStorage.

To combine the services, place them under **one origin** with a reverse proxy:
route /login/, /register/, /profile/, /user-assets/, /users/, /login, /register and /refresh to
User Service, /wallet/, /tickets and /ui/event/ to Ticket Service, and /events/ to Event Service.
The reverse proxy belongs to the overall team integration and is not changed here.
The team's open PR #2 (`feature/project-compose`) defines the common web origin on
port 8080 by default. After integrating the services, start Compose at the repository
root and use that origin (for example, http://localhost:8080).
All services must share the same strong `JWT_SECRET_KEY`. Separate host ports
8001/8002/8003 are different origins: their sessionStorage is not shared.

### Verify login → buying a ticket (through the shared proxy)

1. Ensure Event Service has an event with ID 1. Open
   `/login/?next=%2Fwallet%2F%3Fevent_id%3D1` through the shared origin.
2. Sign in with an existing user; the UI redirects to `/wallet/?event_id=1`.
3. For a new account, follow the registration link (which preserves `next`),
   register, and confirm the same wallet redirect.
4. In DevTools, verify that only the access token is stored by User Service in
   `sessionStorage.access_token`; no refresh token is stored and no token is in the URL.
   Ticket Service reads this token, sends it with `Authorization: Bearer ...`,
   calls User Service `GET /users/{id}`, and continues checkout.
5. Open `/login/` without `next` and confirm ordinary login directs to `/events/`.
6. Open `/profile/` and save updated contact information.

Real ticket checkout and event rendering require Ticket Service, Event Service,
the shared proxy and actual event data; User Service alone does not serve these pages.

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

The browser test runs on a real Chromium at 360px and 1280px. At each width it
creates a fresh account and checks registration and login with
`next=/wallet/?event_id=1`, plain login to `/events/`, safe fallback for unsafe
addresses, the exact access token in sessionStorage and no refresh token, real
authentication against `GET /users/me`, editable profile, logout and reauthentication.
The destination HTML documents from Ticket/Event Service and a 401 on
profile save are simulated. Login requests are forwarded unchanged to the real
backend, with their responses captured before navigation; all normal User
Service API requests use the running service. Thus it tests User Service's
handoff but not actual
ticket purchasing or Event Service rendering. It leaves the test accounts
in the disposable local database. Pass `--screenshots-dir <folder>` to capture
the login, registration, and profile layouts at both widths.

### Verification results (2026-12-20)

- SQLite: 11 passed, 1 skipped (parallel registration requires PostgreSQL).
- PostgreSQL 16: 12 passed; Alembic upgrade/downgrade/upgrade succeeded.
- Real Chromium: registration, checkout login, ordinary login, invalid next,
  access-token handoff, profile editing and logout passed at 360px and 1280px.
- Ruff: all checks passed.
- End-to-end purchase and actual Event/Ticket page rendering remain integration
  checks for the shared proxy.
