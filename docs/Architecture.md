# Boardly — Architecture

## 1. Purpose

This document describes the current structure of the Boardly project, its frontend technologies, and the planned separation between frontend, backend, database, and AI services.

## 2. Current Project Structure

Based on the current VS Code Explorer:

- `docs/` — project documentation.
- `public/` — public assets, including SVG icons.
- `src/` — frontend source files.
- `dist/` — generated frontend build output.
- `node_modules/` — installed JavaScript dependencies.
- `package.json` — project metadata, dependencies, and scripts.
- `index.html` — HTML entry document.

The frontend lives at the repository root in `src/`; the implemented FastAPI backend is in `Backend/`.

## 3. Frontend Architecture

### Technologies

- **React:** UI component library.
- **TypeScript:** typed programming language.
- **Vite:** development server and build tool.
- **React Leaflet and Leaflet:** interactive map functionality.
- **Oxlint:** code linting.

### Important Source Areas

- `src/app/App.tsx` — application shell, demo previews, and public listing integration.
- `src/features/auth/` — authentication API client and sign-in experience.
- `src/features/properties/`, `src/features/tenants/`, and `src/features/finances/` — authenticated owner workflows.
- `src/features/listings/` — public listing API client and map.
- `src/features/verification/` — owner document submission and reviewer interface.
- `src/styles/` — application styles.

## 4. Current System Boundaries

The React frontend and FastAPI backend are implemented. Email/password owner and renter registration, database-backed server-side sessions, CSRF protection, shared login throttling, authenticated property/room/tenant/assignment persistence, renter stay requests, owner-scoped request decisions, rent-charge/manual receipt/reversal APIs, income/expense APIs, cash-basis dashboard summaries, on-demand financial and occupancy reports, Resend-backed password recovery, and owner-scoped authorization are implemented. Property and room photo upload is implemented for new records, with owner-scoped replacement, validated/re-encoded private local storage, and public listing image delivery for eligible listings. New rooms require a number and bed count; occupancy type is derived from the count, while bathroom access and studio style are separate fields. Owner acceptance reserves a room; a separate owner move-in action creates and links an active tenant assignment. Linked renter accounts can view their own active tenancy and its recorded rent history and can update that assignment's manually selected presence after acknowledging the in-product notice. These new renter tenancy changes are implemented in source but have not been verified by builds or database-backed checks. The owner profile displays and updates its private phone number and verification status. Account export and reversible closure-review requests are also available; actual closure processing, complete correction procedures, and data retention/deletion rules remain pending. Production hosting/database configuration, renter messaging, automated retention, spam protection, and connected AI are not implemented. Verification UI/API exists; production operations remain outstanding.


### Frontend
The React, TypeScript, and Vite application exists in the project root and provides the current user interface.

### Backend
A FastAPI application exists in `Backend/`, with `/`, `/health`, `/api/v1/auth/*`, and protected property/room/tenant/assignment endpoints. Authentication and owner APIs use PostgreSQL when `DATABASE_URL` is configured.

Local PostgreSQL tests cover authentication, persisted session expiry/revocation, CSRF, shared login limits, cross-owner isolation, tenant lifecycle, assignments, and privacy-sensitive logging. This does not establish production readiness or complete Boardly business logic.

### Database
PostgreSQL is the selected relational database. SQLAlchemy models and Alembic revisions define application tables, including nullable storage keys for property and room images so existing records can be migrated without fabricated photos. Authentication and owner property/room/tenant/assignment/rent/income/expense API access are database-backed. Financial summary, financial report, CSV export, and occupancy report calculations are server-side and use the existing normalized records; no report table or permanent report-file storage is added. The seeded demo preview still uses mock state. No production database is configured or connected.

### AI Services
A production-connected AI service has not been implemented. AI features remain subject to architecture planning and approval.

## 5. Planned Architecture

Current implementation and remaining areas:

- **Frontend:** authenticated owner property, tenant, finance, dashboard, and reports workflows use APIs. The connected owner dashboard loads owner-scoped summaries, selected-property room occupancy, property records, and receipt-level recent rent activity. The connected Reports section loads date-filtered financial and occupancy reports and downloads a CSV through the authenticated API. Public renter listing browsing is connected in configured connected mode. The owner and renter demo previews can be switched in the same browser session to exercise fictional room requests, acceptance, and messaging together; this state is in-memory only and is cleared when leaving the preview. It does not deliver to authenticated accounts.
- **Backend:** implemented email/password auth, database sessions, CSRF, shared login throttling, owner-scoped property/room/tenant/assignment APIs, rent charges/manual receipts/reversals, income/expenses, audit events, cash-basis summaries, verification workflow APIs, and public listing reads. Verification files use a persistent Compose volume; final decisions set a 24-hour deletion deadline, checked every 15 minutes by a cleanup service. Production deployment remains unverified.
- **Property photos:** new owner property and room creation requires one JPEG/PNG/WebP image (up to 5 MiB). The API validates and decodes the image, re-encodes it as JPEG to remove metadata, and stores it outside the public web root; Compose persists it in a backend-only named volume. Owner image routes require the authenticated owner. Public listing routes serve property images only for active listings with verified owners and room images only for available rooms on those listings. Existing rows may have no photo; activation/availability transitions require an image. Production volume backup, recovery, and retention procedures remain to be decided and verified.
- **Database:** PostgreSQL models and migrations cover property, room, tenant, session, assignment, rent, income, expense, audit, login-limit, invitation, and verification records. Core owner workflows were tested against disposable local PostgreSQL; there is no production database.
- **AI services:** not implemented; assistant and recommendation features remain planned and approval-gated.

### Subscription plan enforcement

The existing subscription catalog assigns new authenticated owners to Free. Plan limits for property and room creation are checked by the FastAPI API, and Pro-only income, expense, and financial-report endpoints reject Free subscriptions. Free rent-charge access is limited to the current month. The sample-data frontend can preview all three tiers, but preview selection is in-memory only and does not update a subscription. No payment provider or paid-plan activation workflow is configured. Premium AI features are not integrated.

### Deployment and Environment Boundaries

The development environment and production deployment are separate concerns.

The production hosting provider, domain, HTTPS configuration, environment-variable management, database hosting, backup strategy, monitoring, and deployment process have not been implemented. The Compose verification volume supports local/staging persistence only; backup-copy expiry and production storage protection remain undecided. A preview architecture has been documented as a proposal, not deployed.

These decisions must be evaluated during architecture planning rather than assumed to be implemented.

### Container architecture — implemented for local/staging validation

The repository now has a production-style container layout without embedding
secrets:

- Root `Dockerfile`: builds the React/Vite frontend with Node and serves the
  static result through Nginx.
- `Backend/Dockerfile`: installs the FastAPI dependencies, runs as a non-root
  user, and exposes the backend health check through `/ready`.
- `compose.yaml`: starts PostgreSQL, runs `alembic upgrade head` in a one-shot
  migration service, then starts the backend and frontend services on an
  internal Docker network.
- `nginx.conf`: serves the single-page application and proxies `/api/` to the
  backend so browser requests use the same origin.
- Container builds set `VITE_API_BASE_URL=/`; the frontend normalizes that
  marker to a same-origin request base. Absolute API origins remain supported
  outside the container setup and retain HTTPS validation.
- `.dockerignore` files exclude `.env` files, local virtual environments,
  caches, tests, and development artifacts from build contexts.

Database passwords and signing keys are required environment variables and are
not stored in source control. `.env.example` contains placeholders only. The
compose stack is a local/staging deployment aid; it is not evidence that
production hosting, HTTPS, backups, monitoring, secret management, or
encrypted verification-document storage has been completed.

## 6. Architecture Maintenance

Update this document whenever the actual project structure or system design changes. Clearly distinguish implemented components from planned components.

## 7. Data Flow and Mock Data

### Current Data Flow

The authenticated owner workspace and authenticated renter request and tenancy screens use the shared session-cookie/CSRF client to access backend APIs. Renter tenancy and payment-history reads are filtered by the authenticated renter's account-linked tenant record and active assignment; renter presence updates use the same link and active-assignment condition. The owner move-in endpoint links the account and creates the tenant and assignment in a transaction after the owner confirms the privacy notice was communicated. The connected owner dashboard reads the authenticated summary endpoint with an optional owner-owned property filter, property/room records, and a receipt-level recent-payments endpoint. The connected Reports section reads owner-scoped financial and occupancy endpoints and requests CSV export without storing generated files. Connected public listing discovery reads public listing data from the backend. The seeded owner dashboard preview remains in-memory mock state, and renter messaging is not connected. The new renter move-in migration and API/UI changes have not yet been verified against a disposable PostgreSQL database or frontend build.

1. Initial sample records are defined in `App.tsx`, including tenants, rooms, expenses, property location, and example listings.
2. `loadDashboardData()` combines the initial data into the dashboard state.
3. React's `useState` manages dashboard data and other interactive UI state.
4. `saveDashboardData()` updates the in-memory dashboard state.
5. React re-renders the interface when state changes.

### Current Limitations

- Dashboard records are sample data, not verified real-world records.
- Changes are held in frontend memory and are not saved to a database.
- Leaving the preview can reset changes to the initial sample data.
- The AI assistant preview uses predefined conditional responses rather than a connected LLM.
- Renter demo payment choices (Cash or GCash) create a clearly labeled synthetic receipt held separately in frontend memory. They do not transfer money, verify payment, change owner-recorded receipts, or notify the owner.
- Financial entries created through the separate prototype preview remain in mock frontend state. The authenticated owner finance workspace is connected to the persistence APIs; its end-to-end browser behavior has not yet been verified.


### Intended Data Flow

React frontend → FastAPI backend → PostgreSQL

The backend validates requests, enforces permissions, and applies business rules before saving or retrieving records. Any future AI feature must use approved backend tools and authorized data.

### Account recovery and privacy controls — partial implementation

The backend sends owner and renter password reset messages through Resend when the backend-only provider settings are configured. Tokens are hashed at rest, expire after 30 minutes, are single-use, and revoke all user sessions when consumed. Account export and reversible closure requests are available in connected workspaces. A user may confirm closure with a password re-check; confirmation disables sign-in and revokes sessions. A dedicated privacy-reviewer role can see a limited closure queue and mark a request under review. This phase does not delete or anonymize linked records or complete closure. The current export explicitly excludes owner-managed tenant/property/financial records and verification document contents. Correction paths, record-level retention/deletion rules, active-property handoff, and qualified Philippine privacy/legal review remain outstanding.

## 8. Architecture Decisions and Change Control

Record significant architecture decisions, including the problem, considered alternatives, selected approach, trade-offs, and approval status.

Do not replace existing technologies, introduce new infrastructure, or make significant changes to database design, authentication, privacy, or external integrations without following the approval requirements in `AGENTS.md`.

Keep this document synchronized with the actual implementation. Mark proposed decisions as Proposed and confirmed decisions as Approved or Implemented, as appropriate.
