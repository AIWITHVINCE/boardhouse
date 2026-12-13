# Boardly Project Blueprint

This document explains how the Boardly project is organized, how the main parts
connect, and what is implemented versus still planned.

## 1. Big-picture structure

```text
Boardly/
├── src/                  React + TypeScript frontend
├── public/               Static public assets
├── Backend/              FastAPI + SQLAlchemy backend
│   ├── app/              API application code
│   ├── migrations/       Alembic database schema changes
│   ├── tests/            Backend and database tests
│   └── scripts/          Local development helpers
├── tests/e2e/            Browser end-to-end tests
├── docs/                 Project requirements and architecture notes
├── scripts/              Frontend build helpers
├── package.json          Frontend commands and dependencies
├── vite.config.ts        Frontend development/build configuration
└── .env                  Local secrets; never expose or commit this file
```

The intended production flow is:

```text
Browser
  ↓
React frontend (src/)
  ↓ HTTP API
FastAPI backend (Backend/app/)
  ↓ SQLAlchemy queries + Alembic schema
PostgreSQL database
```

The frontend must never connect directly to PostgreSQL or contain database
credentials.

## 2. Frontend folders

| Folder or file | Purpose |
|---|---|
| `src/app/` | Application entry point and the main owner/renter page shell. |
| `src/app/App.tsx` | Current navigation, owner preview dashboard, settings, theme controls, logout behavior, and demo state. |
| `src/app/main.tsx` | React application bootstrap. |
| `src/features/auth/` | Owner/renter sign-in, registration screens, pricing cards, and authentication API client. |
| `src/features/properties/` | Owner property setup and property details. |
| `src/features/tenants/` | Tenant management screens and API client. |
| `src/features/finances/` | Income, expense, rent, and finance screens and API client. |
| `src/features/listings/` | Public listing API client, listing display, and map components. |
| `src/features/verification/` | Owner verification and reviewer interfaces and API client. |
| `src/styles/` | Global styles, authentication styles, owner dashboard styles, themes, and accessibility rules. |
| `src/assets/` | Frontend image and starter assets. |
| `public/` | Files served directly, such as icons, favicon, and the landing-page QR image. |

### Frontend status

- The public landing page and owner preview are implemented.
- The owner preview includes light/dark mode, selectable accent colors, and a
  visible logout/exit control.
- The owner preview still uses fictional in-memory data and is not a secure
  authenticated workspace.
- Authenticated property, tenant, and finance screens have API integration in
  the current codebase.
- Renter accounts, stay requests, messaging, and connected AI are not yet
  complete production workflows.

## 3. Backend folders

| Folder or file | Purpose |
|---|---|
| `Backend/app/main.py` | Creates the FastAPI application, middleware, health routes, property/room routes, and router registration. |
| `Backend/app/routers/auth.py` | Registration, login, sessions, CSRF refresh, password changes, and logout. |
| `Backend/app/routers/profile.py` | Owner phone visibility and current subscription profile API. |
| `Backend/app/routers/public.py` | Public verified property listing reads. |
| `Backend/app/routers/tenants.py` | Owner-scoped tenant records and lifecycle operations. |
| `Backend/app/routers/assignments.py` | Room assignment, transfer, and move-out operations. |
| `Backend/app/routers/rent.py` | Rent charges, manual receipts, payment history, and reversals. |
| `Backend/app/routers/financial.py` | Income, expense, and financial summary operations. |
| `Backend/app/routers/verification.py` | Owner verification cases, documents, and reviewer actions. |
| `Backend/app/core/` | Security, settings, logging, rate limits, money calculations, and verification storage. |
| `Backend/app/db/models.py` | SQLAlchemy database models and integrity constraints. |
| `Backend/app/db/session.py` | Database engine and request-scoped sessions. |
| `Backend/app/db/queries.py` | Shared database queries and connection checks. |
| `Backend/migrations/` | Alembic configuration and versioned database changes. |
| `Backend/tests/` | Backend API, authorization, configuration, and schema tests. |
| `Backend/scripts/` | Local helper scripts for development and test scenarios. |

## 4. Database blueprint

The current database is PostgreSQL. Alembic migrations are applied in order;
the current approved head is migration `c9e1b4a7d2f0`.

### Main relationships

```text
users
  └── owners
        ├── properties
        │     ├── property_policies       one policy per property
        │     ├── rooms
        │     │     └── room_assignments ── tenants
        │     └── property_amenities
        ├── subscriptions ── subscription_plans
        │                         └── subscription_plan_features
        ├── income_entries
        ├── expenses
        ├── rent_charges ── rent_receipts ── rent_receipt_reversals
        ├── verification_cases ── verification_documents
        ├── owner_invitations
        ├── sessions
        ├── login_attempts
        └── audit_events
```

### Important database rules

- Every protected owner record is scoped to its owner.
- Existing properties receive default policy values during migration:
  `No curfew` and `All genders`.
- Owner phone numbers use international format validation and are public only
  when the owner explicitly enables `phone_public`.
- The subscription catalog contains FREE, PRO, and PREMIUM plans using PHP
  pricing and the approved feature lists.
- Existing owners receive an explicit active FREE subscription during the
  migration.
- Subscription schema is prepared for future billing, but no payment provider,
  checkout, or automatic charging is implemented.
- Financial totals are calculated by application logic, not by AI.

## 5. Important application flows

### Owner registration

```text
Invitation → registration form → backend validation
  → User + Owner records → active FREE subscription
  → server session + CSRF token → owner API access
```

### Owner property management

```text
Owner frontend form
  → authenticated FastAPI route
  → owner authorization check
  → SQLAlchemy transaction
  → PostgreSQL property/room/policy records
```

### Public listing discovery

```text
Public listing request
  → only active properties owned by verified owners
  → available rooms, amenities, property policy
  → owner phone only when phone_public = true
```

## 6. Tests and checks

From the project root:

```powershell
npm.cmd run build
npm.cmd run test:e2e -- tests/e2e/frontend-mode.spec.ts
```

From `Backend/`:

```powershell
..\\.venv\\Scripts\\python.exe -m pytest -q tests/test_database_configuration.py
..\\.venv\\Scripts\\alembic.exe heads
```

Database schema tests require a dedicated local PostgreSQL test database set in
`BOARDLY_TEST_DATABASE_URL`. Never point that variable at important data.

## 7. Implemented, planned, and undecided

### Implemented

- React/Vite frontend and FastAPI backend.
- PostgreSQL models and Alembic migrations.
- Owner authentication, sessions, CSRF checks, and login throttling.
- Owner-scoped properties, rooms, tenants, assignments, rent, income, and
  expense APIs.
- Public listing reads.
- Owner phone visibility, property policies, and subscription catalog schema.

### Planned or incomplete

- Production deployment, HTTPS, monitoring, backups, and recovery procedures.
- Password recovery and email delivery.
- Renter accounts, stay requests, and messaging APIs.
- Real subscription billing and payment-provider integration.
- Connected AI assistant and AI listing generation.
- Complete browser end-to-end coverage for connected owner workflows.

### Approval required before implementation

- Privacy policy, retention rules, and consent/tracking decisions.
- Production secrets, CORS, HTTPS, rate-limit, and deployment configuration.
- Payment provider selection and billing workflow.
- AI provider, model, authorized data tools, and data-sharing behavior.

## 8. Where to read next

- Requirements: `docs/Requirements.md`
- Architecture notes: `docs/Architecture.md`
- System architecture: `docs/System_Architecture.md`
- Development roadmap: `docs/Development_Roadmap.md`
- Backend runtime and migration commands: `Backend/README.md`
- Frontend usage and prototype limitations: `README.md`
- Engineering and approval rules: `AGENTS.md`
