# Boardly — Tech Stack and Deployment Readiness

## 1. Purpose

This document describes Boardly's current technologies, planned backend, development tools, and requirements for deployment.

Technologies must be labeled accurately as implemented, planned, or not yet decided. Do not assume a feature is implemented just because it appears in the project plan.

## 2. Current Project Structure

- `src/` — current frontend source code.
- `public/` — public frontend assets.
- `docs/` — project documentation.
- `Backend/` — FastAPI backend, SQLAlchemy models, Alembic migrations, and tests.
- `dist/` — generated frontend production build output.
- `node_modules/` — installed JavaScript dependencies.
- `package.json` — frontend dependencies and available scripts.

The frontend currently lives in the project root, primarily inside `src/`. Do not move files or restructure folders without first reviewing the existing project.

## 3. Frontend Technologies

| Technology | Purpose | Status |
|---|---|---|
| React 19 | Builds the user interface | Implemented |
| TypeScript 6 | Provides JavaScript type checking | Implemented |
| Vite 8 | Development server and production builds | Implemented |
| React DOM | Renders React components in the browser | Implemented |
| Leaflet | Interactive maps | Installed |
| React Leaflet | Uses Leaflet maps in React | Installed |
| Oxlint | Code linting | Configured |
| npm | Manages frontend packages and scripts | Implemented |

### Available commands

- `npm run dev` — start the development server.
- `npm run build` — run TypeScript build checks and create the production frontend build.
- `npm run lint` — run Oxlint.
- `npm run preview` — preview the production build locally.

Passing a local build does not, by itself, mean the application is production-ready.

## 4. Backend Technologies

### Selected backend language

**Python**

Python will be used to develop Boardly's backend.

| Component | Purpose | Status |
|---|---|---|
| Python | Backend programming language | Selected |
| FastAPI | Exposes API endpoints and handles requests | Implemented |
| SQLAlchemy | PostgreSQL ORM and data models | Implemented |
| Alembic | Database migrations | Implemented |
| REST API | Connects the frontend to backend services | Implemented for owner workflows and public listing reads |
| Request validation | Checks incoming data before processing | Implemented for current API workflows |
| Business logic | Handles rent, receipts, income, expenses, and financial summaries | Implemented and locally tested for owner finance workflows |
| Authentication and authorization | Protects accounts and restricts access to user data | Implemented for owner sessions and owner-scoped operations |
| Error handling and logging | Handles failures and helps investigate problems | Implemented with safe server errors and structured operational logs |
| Automated backend tests | Verifies API and business logic behavior | Implemented for schema, auth, CSRF, limits, finance, and owner isolation |

Core owner APIs and PostgreSQL migrations have been tested against disposable local test databases. The verification submission/reviewer workflow was added later; its complete database-backed execution remains unverified. The seeded dashboard and renter preview still contain mock state.

## 5. Database and Data Storage

The authenticated owner workspace uses PostgreSQL-backed APIs for properties, rooms, tenants, assignments, rent charges/receipts/reversals, income, expenses, and summaries. Room number, bed count, studio style, and bathroom access are stored on room records; the backend derives private/shared occupancy from bed count. Active-assignment presence is owner-maintained on the assignment and cleared when it ends or transfers. Owners can edit tenant contact fields; tenants do not yet have linked accounts for self-service changes. Owners can delete rooms with no assignment or stay-request history and tenant records with no assignment history. Owner appearance presets are saved in browser local storage after the owner applies them. Property photos are required while room photos are optional and can be added or replaced later. Photos are validated and re-encoded by the backend, stored in a private local directory (a backend-only named volume in Compose), and referenced by nullable database storage keys. Public listing discovery can read active listings and eligible photos from the API in connected mode. The seeded dashboard and renter preview still contain mock data, and no production database is configured. Production photo-volume backups, recovery, and retention still need an operational decision and verification.

The backend will need persistent storage for information such as:

- User accounts and roles
- Boarding-house properties and rooms
- Tenant records
- Rent payments and payment verification status
- Income and expense records
- Listings and availability
- Relevant audit records

Database credentials must be supplied through the backend process environment or a suitable secrets manager, never committed to Git or placed in frontend configuration. The backend database layer reads `DATABASE_URL`; it does not load `.env` files.

## 6. AI Integration

### Current implementation

The current assistant preview uses predefined conditional responses and frontend sample data. A connected LLM or production AI service has not been confirmed.

### Planned AI capabilities

- Owner business assistant
- Listing description generation
- Property recommendations
- Natural-language questions about authorized business records

### AI safety and reliability requirements

- AI must not invent payment records, tenants, property availability, or financial totals.
- Financial calculations must be performed by validated application logic, not guessed by an LLM.
- AI must only access records that the authenticated user is authorized to view.
- Sensitive information must not be sent to an external AI provider without an approved data-handling design.
- AI-generated content should be checked before important actions are performed.

## 7. Payment Handling

The current payment interaction is a demo. It does not transfer money or verify real payments.

The planned initial payment workflow may use manual GCash verification:

1. Tenant pays through the supported payment method.
2. Tenant submits the payment reference or proof.
3. Owner reviews the submitted information.
4. Owner confirms or rejects the payment.
5. The backend records the result and updates the payment status.

This workflow must be implemented and tested on the backend. Automated payment verification requires a supported integration and must not be claimed unless it has actually been implemented.

## 8. Security Requirements

Before production deployment:

- Implement and test authentication.
- Enforce authorization on the backend for every protected operation.
- Validate and sanitize incoming data appropriately.
- Store passwords using a secure password-hashing method if password authentication is implemented.
- Keep API keys, database credentials, and other secrets out of source control.
- Use HTTPS in production.
- Configure appropriate CORS rules.
- Prevent users from accessing another owner's private records.
- Add suitable rate limiting and abuse protection.
- Avoid exposing sensitive data in logs or error messages.
- Back up important production data and plan how to restore it.
- Review dependencies and update vulnerable packages.

These are launch requirements. Several protections are implemented and locally tested, but production configuration and operational controls remain incomplete; see the implementation checklist and progress log for evidence and outstanding work.

## 9. Deployment Requirements

### Frontend

- [x] React and TypeScript project exists.
- [x] Vite development and build scripts are configured.
- [x] Frontend build and TypeScript checks have been verified locally with `npm run build`.
- [ ] Production environment configuration has been reviewed.
- [ ] Frontend has been deployed to a hosting provider.
- [ ] Production routing, assets, and API connectivity have been tested.

### Python backend

- [x] Python selected as the intended backend language.
- [x] FastAPI framework selected and installed.
- [x] FastAPI backend implemented with authenticated owner APIs and public listing reads.
- [x] Core API validation, error handling, authentication, and authorization implemented and locally tested.
- [x] Backend dependencies recorded in Python dependency files.
- [ ] Environment variables and secrets configured.
- [ ] Backend deployed to a hosting provider.
- [ ] Health checks, logs, and error monitoring configured.

### Database

- [x] PostgreSQL selected.
- [x] Initial database schema and migrations created and tested against a disposable local PostgreSQL database.
- [ ] Database access permissions configured.
- [ ] Production connection configured securely.
- [ ] Backup and restore process tested.

### Whole application

- [ ] Frontend connected to the deployed backend.
- [ ] CORS and HTTPS configured.
- [ ] Core owner and renter workflows verified end to end in the browser.
- [x] Financial calculations and payment/receipt status changes tested against disposable PostgreSQL.
- [x] Backend unauthorized-access and owner-isolation tests completed for implemented owner workflows.
- [x] Demo/sample workflows are identified as mock and separated from authenticated owner API state.
- [ ] Deployment and rollback procedures documented.

## 10. Current Deployment Status

**Current state: partially integrated application; production readiness not yet verified.**

The frontend build and lint commands pass locally. Authenticated owner management and financial screens use backend APIs; connected public listing discovery can read live API data. The owner dashboard preview and many renter actions remain mock or unavailable.

Boardly is not ready for public production deployment. Resend-backed password recovery is implemented but requires production credentials, a verified sender, and a configured HTTPS app URL. Account export and reversible closure-review requests are implemented, while closure processing, comprehensive correction procedures, and record-level retention/deletion decisions remain incomplete. Production hosting/database configuration, privacy/legal review, backup/restore, monitoring, rollback, and deployment verification also remain incomplete.

A frontend demo deployment may be possible before those components exist, but it must not be presented as a fully functioning production service.

## 11. Maintenance Rules

1. Update this document when a technology is selected, implemented, or replaced.
2. Verify implementation in the actual codebase before changing a status to implemented.
3. Keep planned features separate from completed features.
4. Do not install additional frameworks or restructure the project without checking the existing setup first.
5. Keep secrets and real user data out of documentation, source control, and demo data.
