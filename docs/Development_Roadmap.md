# Boardly — Development Roadmap

## 1. Purpose

This roadmap organizes Boardly's development into phases. Each phase should be tested before moving to the next one.

## Phase 1: Understand and Stabilize the Frontend

**Status: Implemented; ongoing improvements continue in Phase 6**

- [x] Create the React and TypeScript frontend.
- [x] Build the initial owner and renter interface.
- [x] Add sample dashboard data and demo interactions.
- [x] Add a static owner signup walkthrough with synthetic verification samples and a clearly simulated acceptance step into the sample dashboard.
- [ ] Review the existing frontend files and components.
- [x] Run `npm run build` and fix any errors.
- [x] Identify which features work and which are only visual demonstrations.
- [x] Document important components and current limitations.

**Completion goal:** The existing prototype builds successfully, and its implemented features and limitations are understood.

## Phase 2: Design the Backend

**Status: Implemented for the current owner-first MVP; revisit as product scope evolves**

- [x] Choose FastAPI and document the frontend → API → PostgreSQL structure.
- [x] Define the current API structure, data entities, and relationships.
- [x] Define request and response formats for implemented workflows.
- [x] Plan authentication and owner authorization for the current owner-first scope.
- [x] Define validation and error handling for implemented endpoints.

**Completion goal:** The backend design is documented before implementation begins.

## Phase 3: Build the Python Backend

**Status: Core owner workflows implemented; verification workflow database validation remains pending**

- [x] Create the backend project structure.
- [x] Set up the Python environment and dependencies.
- [x] Implement the FastAPI application and health-check endpoint.
- [x] Implement request validation and safe error handling for implemented endpoints.
- [x] Add automated tests for the PostgreSQL schema and core owner workflows.
- [x] Add authentication, owner-scope, CSRF, login-limit, property/room, tenant, assignment, and financial API tests.
- [x] Document how to run the backend locally.
- [x] Run the complete verification upload/review workflow against an isolated PostgreSQL test database.

**Completion goal:** The backend runs locally and its initial API endpoints pass tests.

## Phase 4: Add the Database

**Status: Backend persistence implemented and tested locally for owner, property, room, tenant, assignment, rent, income, expense, and summary records. No production database is configured.**

- [x] Select PostgreSQL.
- [x] Approve the owner-first database schema.
- [x] Implement SQLAlchemy models, environment-driven database connection configuration, and initial Alembic migration.
- [x] Verify the migration and schema constraints on a disposable local PostgreSQL test database.
- [x] Add persistent property and room records through authenticated owner-scoped APIs.
- [x] Add owner-scoped tenant records with notice acknowledgment and lifecycle actions.
- [x] Add room-assignment start, transfer, and end operations.
- [x] Add rent-charge, manual receipt, and reversal APIs using the approved schema.
- [x] Add income and expense APIs with void-and-replacement history.
- [x] Test persistent record creation, retrieval, financial calculations, and owner isolation.

**Completion goal:** Boardly stores and retrieves approved owner records through owner-authorized APIs. Backend records and finance APIs are locally verified; production persistence is not configured.

## Phase 5: Implement Core Business Features

**Status: Core owner backend workflows implemented and locally tested; newly added verification workflow awaits database-backed validation.**

- [x] Implement email/password owner registration and login with Argon2id.
- [x] Protect owner-specific property and room records with session-derived identity and CSRF.
- [x] Implement persistent property and room management.
- [x] Store a room number and bed count, show owner-maintained tenant presence on active assignments, and separate tenant location from payment tracking.
- [x] Derive room occupancy type from bed count and store bathroom access and studio style separately.
- [x] Add owner-selectable workspace color presets with an explicit Save action.
- [x] Require a property cover photo; allow room photos to be added during creation or replaced later; show owner and eligible public listing photos.
- [x] Allow deletion of rooms with no assignment or stay-request history; block deletion when linked history exists.
- [x] Add tenant profile editing and permanent deletion for tenant records without assignment history; preserve linked records through archive/anonymization workflows.
- [x] Implement tenant management and privacy-sensitive lifecycle handling using synthetic data.
- [x] Implement rent-charge tracking, manual receipts, reversals, and payment balances.
- [x] Implement income and expense tracking with correction history.
- [x] Calculate cash-basis totals and outstanding/overdue balances using backend logic.
- [x] Add tests for financial calculations and permissions.

**Completion goal:** The core owner workflows operate through the backend and database.

## Phase 6: Connect the Frontend and Backend

**Status: In progress — core owner screens, renter actions, public listing discovery, and persistence E2E are connected; production deployment remains**

- [x] Connect authentication and property/room setup to the API.
- [x] Display and update the signed-in owner's profile phone number and verification status.
- [x] Show property cover photos and room thumbnails in the owner workspace; expose eligible property and room photos on public listings.
- [x] Connect owner tenant and financial workflows to their implemented APIs.
- [x] Connect public renter listing discovery to the public listings API in connected mode.
- [x] Connect owner financial and occupancy reports, including authenticated CSV export, to existing normalized financial records.
- [ ] Replace remaining mock-data operations with API calls where an approved backend contract exists.
- [x] Add loading, success, empty, and error states to the connected workflows.
- [x] Show specific actionable API validation/conflict messages while hiding unexpected development/server details from users.
- [x] Test the connected owner property, room, tenant, assignment, and finance workflows end to end in `tests/e2e/owner-workflow.spec.ts`.
- [x] Verify backend owner-scope and unauthorized-access behavior through backend integration tests.
- [x] Verify connected owner data persists after browser refresh and backend restart in the owner workflow E2E coverage.
- [x] Test the authenticated renter account and stay-request submission flow in connected frontend E2E coverage.
- [x] Implement the approved renter account, stay-request submission, renter request history, and owner-scoped accept/decline API contract.
- [ ] Verify owner-confirmed move-in, renter account-to-tenant linking, tenant presence self-service, read-only rent history, and renter-requested room transfers against PostgreSQL and in the browser. Implementation is present in source; verification has not been run.
- [x] Define the approved renter-account and stay-request contract: authenticated renter accounts, owner-scoped request visibility, room/property validation, and stored renter contact details.

### Account lifecycle and privacy controls — in progress

- [x] Add authenticated account export for account identity, owner profile metadata, verification metadata, subscription summary, and the account's own renter requests; return explicit scope exclusions.
- [x] Add reversible account-closure review requests that do not disable accounts or remove linked records.
- [x] Add password-confirmed closure that disables sign-in and revokes sessions, plus a separate limited privacy-reviewer queue.
- [ ] Define account closure completion, support/appeal handling, active-property handoff, and record-level retention before implementing deletion or anonymization.
- [x] Select Resend and implement expiring single-use password reset tokens and owner/renter recovery screens. Delivery requires backend environment configuration and a verified sender.
- [ ] Define correction paths for all account-held personal data, including renter request contact fields.
- [ ] Decide record-level retention and deletion/anonymization behavior for account closure and tenant records; obtain qualified Philippine privacy/legal review before processing closure requests.
- [x] Set verification-document deletion eligibility to 24 hours after a final decision and add a retryable cleanup service that checks every 15 minutes.
- [x] Persist Compose verification files in a private named volume across backend container replacement.
- [ ] Verify verification cleanup and persistent-volume behavior; decide production backup-copy expiry, encryption, and restoration procedures before launch.

**Current limitation:** The authenticated owner workspace, renter stay requests, renter tenancy/presence/payment history, and public listing browsing use backend APIs wherever an approved contract exists; the newly added move-in and renter tenancy workflows have not been verified. The separate seeded owner/renter preview remains intentionally mock-only. A preview role switch lets a user exercise sample stay requests, owner acceptance, and messages between both sides in one browser session; this state is in memory and clears when leaving the preview. It does not deliver messages to authenticated accounts. The owner preview assistant uses predefined responses and has no approved backend contract; renters have no AI assistant feature. Preview profile/settings persistence, report export, and listing-management operations also have no approved backend contract and must not be presented as live. Retention automation, spam protection, and production privacy-policy decisions remain incomplete.

**Completion goal:** The frontend uses real backend data for implemented features.

## Phase 7: Prepare for Deployment

**Status: In progress — container definitions added; deployment verification remains**

- [x] Add production-style local/staging container definitions for frontend, backend, migrations, and PostgreSQL.
- [ ] Verify same-origin `/api` routing through Nginx in rebuilt containers.
- [x] Keep credentials and signing keys outside images and source control.
- [ ] Verify the production frontend build.
- [ ] Configure production environment variables.
- [ ] Deploy the backend.
- [ ] Provision and secure the production database.
- [ ] Deploy the frontend.
- [ ] Configure HTTPS, CORS, and production routing.
- [ ] Test the deployed application.
- [ ] Configure logs, monitoring, and database backups.
- [ ] Document deployment and recovery procedures.

**Completion goal:** The production environment works securely and has been tested.

## Phase 8: Add AI Features

**Status: Planned — after core backend and data security**

- [ ] Select an AI model or provider.
- [ ] Design secure backend tools for retrieving authorized data.
- [ ] Implement the AI business assistant.
- [ ] Add AI-generated listing descriptions.
- [ ] Explore property recommendations.
- [ ] Prevent AI from inventing financial data or payment status.
- [ ] Evaluate responses for correctness, privacy, and reliability.

**Completion goal:** AI features use trusted application data and enforce the same access permissions as the rest of Boardly.

## Phase 9: Improve and Expand

**Status: Future**

- [ ] Explore automated payment verification through a supported integration.
- [ ] Improve analytics and reporting.
- [ ] Add additional owner and renter features based on user feedback.
- [ ] Improve performance, accessibility, and usability.
- [ ] Review security and operational costs regularly.

**Completion goal:** Improvements are guided by testing, feedback, and actual product needs.

## Development Rules

1. Inspect existing code before modifying it.
2. Build one feature at a time.
3. Do not mark a task complete until it has been tested.
4. Do not replace working functionality without understanding its dependencies.
5. Do not store secrets in source code or documentation.
6. Keep mock data separate from real production data.
7. Update documentation when architecture or implementation changes.
8. Do not implement AI before the relevant data, permissions, and backend tools are ready.
