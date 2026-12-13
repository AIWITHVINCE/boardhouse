# Boardly Backend

## 1. Overview

The Boardly backend will handle the server-side logic of the Boardly platform. It will connect the frontend to the database and provide secure access to application features and private services.

Boardly is a boarding-house management and discovery platform designed primarily for boarding-house owners, with features that help renters find suitable accommodation.

## 2. Responsibilities

The backend is planned to handle:

- **Authentication and authorization:** Manage user identity and control access to protected features.
- **Property and room management:** Store and manage boarding-house listings, rooms, and availability.
- **Tenant management:** Manage tenant records and relevant rental information.
- **Rent and payment tracking:** Record rent payments and their verification status.
- **Financial management:** Manage income, expenses, and profit calculations.
- **API services:** Allow the frontend to communicate with the backend.
- **AI integration:** Connect to a local Ollama model for approved AI-assisted features.

## 3. Backend Technology Stack

| Component | Planned technology | Status |
|---|---|---|
| Backend language | Python | Selected |
| Backend framework | FastAPI | Implemented |
| Database | PostgreSQL | Selected; schema/migration tested locally |
| ORM | SQLAlchemy | Implemented |
| Migrations | Alembic | Implemented |
| Local AI | Ollama | Not connected |
| Frontend | React, TypeScript, Vite | Existing |
| Email verification | To be determined | Deferred |

The approved PostgreSQL schema, additive authentication and tenant-lifecycle migrations, owner/renter registration/login, server-side sessions, CSRF protection, shared login throttling, and owner-scoped property/room/tenant/assignment persistence are implemented and tested on a disposable local PostgreSQL database. Resend-backed password recovery, account export, and reversible closure requests are implemented. The account export has documented scope exclusions; closure processing and retention/deletion rules remain incomplete. Production configuration and deployment remain unverified.

The invitation-only enrollment gate and additive invitation migration are implemented in the current local worktree; their database-backed verification is pending because no dedicated test database URL is configured in this environment.

## 4. Architecture

The planned architecture is:

1. The frontend sends requests to the backend API.
2. The backend validates requests and checks permissions.
3. The backend applies business rules and accesses the database when needed.
4. The backend returns an appropriate response to the frontend.
5. For approved AI features, the backend communicates with the local Ollama service.

Private database credentials and other secrets must remain on the backend side.

## 5. Security Rules

- Never store private credentials in frontend code.
- Never commit real `.env` files or secrets to Git.
- Validate input on the backend, even when the frontend already validates it.
- Check authorization before accessing or modifying protected data.
- Use parameterized database queries or safe database abstractions.
- Keep financial calculations in backend application logic, not in AI-generated answers.
- Never let the AI invent payments, financial records, or room availability.
- Do not treat a payment as verified based only on a frontend claim.
- Avoid exposing passwords, tokens, and other sensitive information in logs or error messages.

## 6. Development Status

**Current status: PostgreSQL-backed owner authentication, protected property/room/tenant/assignment APIs, and shared login throttling implemented; financial workflows remain pending.**

- [x] Frontend project exists.
- [x] FastAPI application with PostgreSQL-backed property/room endpoints.
- [x] Python backend environment setup.
- [ ] Production PostgreSQL configuration.
- [x] SQLAlchemy database models and initial Alembic migration (verified on a disposable local PostgreSQL test database).
- [x] Local PostgreSQL persistence for authenticated property/room workflows.
- [ ] Production database configuration.
- [x] Persistent owner property, room, tenant, and room-assignment workflows.
- [x] Email/password owner registration and login with Argon2id hashes.
- [x] Database-backed cookie sessions, session-derived owner identity, CSRF checks, and shared login throttling.
- [x] Frontend authentication and authenticated property/room setup integration.
- [x] Tenant and room-assignment APIs with privacy acknowledgment and lifecycle metadata.
- [x] Owner-scoped tenant audit history.
- [ ] Rent, income, expense, and financial audit workflows.
- [ ] Ollama integration.
- [x] PostgreSQL schema tests.
- [x] Authentication/authorization tests for the implemented workflows.
- [ ] Production Resend credentials/sender and HTTPS URL configuration, broader security review, and deployment checks.

## 7. Local runtime configuration

Set `BOARDLY_ENV=development` explicitly for localhost HTTP, which enables the Vite default origins `http://localhost:5173` and `http://127.0.0.1:5173` and the separate non-secure development cookie name. In development only, the backend loads the repository-root `.env` without overriding values already supplied by the process. It accepts `BOARDLY_DB_HOST`, `BOARDLY_DB_PORT`, `BOARDLY_DB_NAME`, `BOARDLY_DB_USER`, and `BOARDLY_DB_PASSWORD`; passwords are passed through SQLAlchemy's URL builder rather than interpolated into a connection string. A process-provided `DATABASE_URL` is also supported.

Do not use `.env` for production. Production must receive database credentials through the deployment environment or an approved secrets manager. If `BOARDLY_ENV` is omitted, the backend uses production-safe cookie settings and no CORS origins. Production origins and trusted proxy behavior are intentionally unset until deployment is approved.

Login throttling requires BOARDLY_RATE_LIMIT_HMAC_KEY to contain at least 32 bytes. It is used only to derive keyed digests for normalized email and source-address limiter keys; configure it through the process environment or an approved secret manager, never source control or the frontend. The source limiter uses the direct client address and does not trust forwarded headers. A reverse-proxy deployment needs an explicit trusted-proxy design before source limits can identify individual clients.

Expired or revoked session records can be removed with python -m app.maintenance cleanup-security-records. Expired login limiter rows are also removed during login checks and by the same maintenance command. Schedule the cleanup command operationally after deployment; scheduling and hosting details remain undecided.

Password recovery is implemented for owner and renter accounts through Resend. Set these backend environment variables to enable it:

- `BOARDLY_RESEND_API_KEY` — use a sending-only key scoped to the verified sender domain.
- `BOARDLY_EMAIL_FROM` — verified sender address, optionally with a display name.
- `BOARDLY_PUBLIC_APP_URL` — the app origin used for reset links; HTTPS is required outside explicit development mode.

The key belongs only in the backend environment or a secrets manager. In `compose.yaml`, local `.env` values are passed to the backend container; no Resend credential is stored in the repository. The API returns the same response for unknown and active addresses, stores only a digest of each 30-minute single-use token, rate-limits requests by keyed email and direct client address, revokes sessions after reset, and clears expired token records with `python -m app.maintenance cleanup-security-records`. Reset tokens are placed in the URL fragment so they are not sent to the web server in HTTP requests. Resend receives the recipient email and reset message content to deliver the email.

## 8. Database commands

Run commands from `Backend/`. For local development, set `BOARDLY_ENV=development` and configure the database variables in the repository-root `.env`; migrations use the same database configuration as the application. Do not put credentials in source control or frontend configuration.

```powershell
$env:BOARDLY_ENV = "development"
.\.venv\Scripts\alembic.exe upgrade head
```

The `/ready` endpoint runs a read-only `SELECT 1` check and returns `503` if the database is unavailable. It does not validate or change the schema.

Schema tests require `BOARDLY_TEST_DATABASE_URL` to point to a dedicated PostgreSQL test database on localhost whose name contains `test`. The tests apply the migration and verify core schema constraints; they do not create production data. Never point this variable at a database containing data you need to keep.

```powershell
$env:BOARDLY_TEST_DATABASE_URL = "<dedicated localhost test database URL>"
.\.venv\Scripts\python.exe -m pytest -q tests\test_database_schema.py
```

The approved owner/property/subscription schema is implemented in migration
`c9e1b4a7d2f0`: owner phone visibility, one-to-one property policies, seeded
FREE/PRO/PREMIUM plan catalogs and features, and an explicit FREE subscription
for existing owners. No payment provider or billing charge workflow is
implemented by that migration.

## 9. Development Principles

Boardly will be developed incrementally. Each feature should be designed, implemented, tested, and documented before moving to the next major feature.

The project will prioritize security, data integrity, privacy, maintainability, and practical requirements appropriate to its current stage.

Features must be documented as implemented only after they have actually been built and verified.

# Controlled owner enrollment

Owner registration requires an operator-issued invitation. For the controlled
pilot, the invitation lifetime is 24 hours and the normalized registration
email must match the invitation email. This match is not proof of mailbox
ownership. Invitation tokens are generated with 256 bits of randomness; only a
SHA-256 token digest is stored.

The approved retention planning assumption is 90 days after an invitation
expires, is consumed, or is revoked. This is an operational proposal, not a
final privacy-policy commitment. `cleanup-owner-invitations` deletes only
terminal invitations beyond that age; do not schedule it until the retention
process has been reviewed alongside the data lifecycle plan.

Only the designated operator should run invitation commands on a trusted
machine with the local environment's database configuration. Never run issuance
through CI or a terminal/session that records output. Deliver the one-time
displayed token in person or through the approved one-time secret-sharing
channel. Do not place tokens in command arguments, URLs, tickets, chat history,
or logs. The operator should verify the intended email separately. Revoke any
unused invitation that may have been exposed.

```powershell
python -m app.maintenance issue-owner-invitation --email owner@example.test
python -m app.maintenance revoke-owner-invitations --email owner@example.test
python -m app.maintenance cleanup-owner-invitations
python -m app.maintenance cleanup-verification-documents
```

The issue command prints the raw token once after its digest has been committed.
The revoke command revokes current unconsumed invitations for the normalized
email. Registration limits use separate account/source counters (5 and 30 per
15-minute window) from login-failure counters.

Owner verification currently requires a National ID and business permit. Files
are stored outside the static frontend path in the persistent
`boardly-verification-documents` Docker volume when using Compose. Final review
decisions set a 24-hour deletion deadline. The `verification-cleanup` service
checks every 15 minutes; a file deletion failure leaves the case record for a
later retry. This means normal cleanup occurs by approximately 24 hours and 15
minutes after the final decision. The database migration updates existing
finalized cases to the same deadline. It does not delete copies in backups.

The Compose volume provides persistence across backend container replacement,
not a production backup or recovery plan. Production storage encryption,
backup expiry, malware scanning, monitoring, and restoration procedures remain
to be decided and verified. Do not use real identity documents in local
development or the current test environment.

### Account closure review

Users may request closure while signed in, then confirm it by re-entering their
password. Confirmation disables the account, revokes its sessions, and places
the request in the privacy-review queue. A privacy reviewer can view the
request's account email and mark it under review. This phase does not delete or
anonymize account, tenant, property, financial, or verification records, and it
does not complete the closure. Record-level retention and active-property
handoff rules still require approval and legal review.

To provision a reviewer, first create a dedicated renter account with no stay
requests. On a trusted operator machine, run:

```powershell
python -m app.maintenance grant-privacy-reviewer --email reviewer@example.test
python -m app.maintenance revoke-privacy-reviewer --email reviewer@example.test
```

The command refuses accounts with stay-request or closure history. Privacy
reviewers have a separate application role and cannot use owner endpoints or
verification-review endpoints. Revocation restores the renter role and revokes
all active sessions. Do not promote a personal renter account.

### Local container stack

The repository includes a production-style local/staging container layout in
the root `compose.yaml`. It runs PostgreSQL, applies Alembic migrations, runs
the FastAPI backend, and serves the Vite build through Nginx. Copy the
placeholder values from the repository-root `.env.example` into a local
ignored `.env` only after replacing them with local-only values, then run:

```powershell
docker compose up --build
```

The frontend is available at `http://localhost:8080`. The compose file does
not copy `.env` files into either image, and the backend receives database and
signing values only as container environment variables. Do not use this local
configuration for a public deployment. Production still needs an approved
secret manager, HTTPS, CORS review, database backups/restoration, monitoring,
and a reviewed encrypted document-storage boundary.
