# Boardly — Implementation Checklist

## Phase 1: Project Verification

- [x] Inspect the existing project structure.
- [x] Verify frontend imports and entry points.
- [x] Identify duplicate source files.
- [x] Verify the FastAPI entry point and imports.
- [x] Run the frontend production build.
- [x] Restore the local Python backend environment from the project requirements.
- [x] Run backend startup and health checks.
- [x] Document failures and proposed fixes.
- [x] Approve and complete the migration.
- [x] Re-run verification after migration.

## Phase 2: Architecture and MVP

- [x] Review the current architecture.
- [x] Confirm the flow: Frontend → FastAPI → PostgreSQL.
- [x] Define the MVP boundaries.
- [x] Approve the first feature: Owner Property and Room Creation.
- [x] Define each component's responsibilities.
- [x] Identify security, privacy, and configuration decisions.

## Phase 3: Database and API Design

- [x] Define the properties table.
- [x] Define the rooms table and its relationship to properties.
- [x] Specify the approved owner-first schema, including tenant and financial records.
- [x] Define ownership and authorization rules.
- [x] Design the property and room API endpoints.
- [x] Define request and response formats.
- [x] Define validation and error handling.
- [x] Prepare the testing plan.
- [x] Review and approve the initial property/room database/API contract (historical scope only).
- [x] Design the PostgreSQL schema and auth model for the owner-first MVP.
  - Earlier approval covered only the initial property/room design.
  - The consolidated owner-first scope adds tenant assignments, rent charges/receipts, income, expenses, dashboard summaries, and approved account/session decisions. The owner approved this design on 2026-10-24.

## Phase 4: Implementation Approval

- [x] Confirm the project verification results.
- [x] Approve the architecture and feature scope.
- [x] Approve the initial property/room database/API contract (historical scope only).
- [x] Confirm owner-first MVP as the current working product direction.
- [x] Confirm account decisions: email/password, self-service registration, no MVP email verification, server-side cookie sessions, seven-day idle timeout, 30-day maximum session lifetime, and CSRF protection.
- [x] Review/approve the revised schema, API contract, financial basis, and authorize the database foundation phase (2026-10-24).
- [x] Approve authentication implementation defaults and authorize session-based remediation (2026-10-24).
  - Approved implementation choices include Argon2id, 12–128 character passwords, seven-day idle/30-day absolute server-side sessions, SHA-256 token digests, host-only cookies, synchronizer CSRF, shared PostgreSQL login throttling, exact configured CORS, and sanitized operational logs.
  - PostgreSQL row-level security remains excluded from this phase and requires a separate production-readiness decision. Password recovery and production origins/proxy settings remain release blockers.
- [x] Verify protected GET requests persist sliding seven-day session expiry without exceeding the 30-day absolute lifetime (26 backend tests passed on disposable local PostgreSQL, 2026-10-24).
- [x] Implement tenant privacy acknowledgment, owner-scoped tenant lifecycle APIs, and room-assignment start/transfer/end using an additive migration.
- [x] Verify tenant validation/reuse, cross-owner isolation, assignment conflicts/transfers, identifier anonymization, historical financial links, audit scoping, and PII-free logs (31 backend tests passed; Alembic drift check clear, 2026-10-24).
- [ ] Finalize Boardly's tenant privacy notice and retention schedule before collecting real tenant data; no fixed period is assumed.

## Phase 5: First Feature Implementation

- [x] Add PostgreSQL database connectivity configuration that reads `DATABASE_URL` from the process environment only; no `.env` file is loaded.
- [x] Implement SQLAlchemy models and the initial Alembic migration for the approved schema.
- [x] Implement PostgreSQL-backed property and room endpoints.
- [x] Implement server-side validation and authenticated session-derived owner scope.
- [x] Connect the frontend to the API.
- [x] Test successful property creation.
- [x] Test room creation and property relationships.
- [x] Test invalid inputs and unauthorized access semantics for the prototype API.
- [x] Verify owner property/room API data persists in PostgreSQL on a disposable local test database.
  - The schema and authenticated property/room APIs were verified against a disposable local PostgreSQL test database; production database configuration is not implemented.
- [x] Run frontend build and backend validation checks.
- [x] Remove latitude and longitude from the property schema and form flow for the approved MVP scope.
- [x] Restore the local Python backend environment from the project requirements.
- [x] Verify live FastAPI `/` and `/health` endpoints on the restored environment.
- [x] Review the property setup flow and remove the approved MVP inconsistencies.
- [x] Confirm property status options match the approved status model.
- [x] Prepare a handoff for the next AI assistant with the verified project state and remaining work.
- [x] Document verified results.

## Phase 6: Review and Next Feature

- [ ] Review the complete frontend-to-database flow.
- [ ] Record remaining bugs and limitations.
- [ ] Confirm the first feature meets its acceptance criteria.
- [ ] Approve the next feature before implementation.

### MVP Validation and Feature Classification — 2026-10-23

- [x] Read the project guidance, implementation checklist, progress log, and relevant architecture/requirements documents.
- [x] Trace property and room data through the setup component, dashboard, and renter listing screens.
- [x] Classify the relevant owner and renter features without removing existing user-facing functionality.
- [x] Show FastAPI validation details and distinguish property-list loading, failure, and empty states.
- [x] Run `npm run build` and `npm run lint` after the cleanup.
- [x] Verify authenticated property/room API behavior in integration tests on the disposable local PostgreSQL database.
  - Owner A/B read/write isolation and spoofed `X-Owner-Id` behavior are covered by the authentication suite.
- [x] Revise and approve the owner-first MVP implementation design, including persistence, authentication, owner/property verification, tenant/rent/financial records, API contracts, frontend data flow, and acceptance tests.
- [x] Implement and connect the authenticated property/room setup flow to persistent API records.
  - Tenant and room-assignment APIs are implemented and tested. Rent-charge and manual receipt/reversal APIs are implemented and tested. The authenticated owner UI now sends only the rent-charge contract fields in the JSON body; the route assignment ID stays in the URL. The browser test verifies successful creation and duplicate-period conflict handling.
- [x] Implement owner-scoped monthly rent charges with explicit due dates, exact decimal amounts, duplicate prevention, balances, overdue calculation, void reasons, and linked replacements.
- [x] Implement owner-recorded manual receipts and append-only full/partial reversals with transaction-safe balance enforcement.
- [x] Verify charge, receipt, and reversal cross-owner isolation and concurrent overpayment rejection against disposable local PostgreSQL.
- [x] Verify initial schema migration remains unchanged and Alembic reports no model/migration drift.
- [x] Implement owner-scoped non-rent income and expense records with append-only void-and-replacement links.
- [x] Implement deterministic owner-scoped cash-basis dashboard summaries and owner-readable audit-event listing.
- [x] Test financial calculations, voided-record exclusion, replacement links, and cross-owner access restrictions.
- [x] Run `npm.cmd run build` using the repository's safe Vite build wrapper and `npm.cmd run lint`; both passed. No project `.env` files or inherited `VITE_*` variables were read. The production bundle emits a 520.71 kB main-chunk advisory.
- [x] Run the complete backend test suite against an isolated disposable localhost PostgreSQL database (37 passed) and confirm Alembic model/migration consistency (`No new upgrade operations detected`; current revision is `d812c7a4e3f1`, head).
- [x] Add pinned Playwright/Chromium E2E tooling and exercise the supported owner workflows with synthetic data. Registration/login/logout, property/room creation, tenant/assignment, partial receipt, income/expense, dashboard/audit, CSRF, API failure/retry, cross-owner isolation, refresh persistence, backend restart persistence, and session expiry passed.
- [x] Complete the rent-charge UI workflow end to end. Playwright creates a charge through the browser UI (201; exact JSON fields verified), displays the backend balance, records a partial receipt and shows the reduced balance, and displays backend dashboard totals. A duplicate month submission returns 409 and the backend conflict message is visible in the UI. No direct API setup is used for charge creation.
- [x] Implement and verify authenticated property and room updates through owner-scoped PATCH APIs and the owner UI. Playwright covered field validation, persisted property and room edits, cross-owner update denial, and assignment-derived room occupancy.
- [ ] Keep public renter discovery, maps, messaging, automated payments, subscriptions, and advanced AI deferred; preserve useful existing UI unless removal is separately approved.

| Feature | Classification | Verified status and notes |
|---|---|---|
| Owner property and room setup | IMPLEMENTED / TESTED | Authenticated property/room create and PATCH APIs use PostgreSQL, session-derived owner scope, CSRF on writes, and persistent normalized property/room amenities. The recorded Playwright run verifies property and room edits persist across refresh and backend restart, validation errors display, cross-owner updates return 404, and active assignments keep rooms displayed as occupied. The current amenity browser rerun is BLOCKED by interrupted Docker access and is not counted as a new pass. |
| Owner dashboard, rooms, rent, expenses, and financial summaries | PARTIALLY IMPLEMENTED | The authenticated owner dashboard now loads owner-scoped summary data, selected-property room/occupancy statistics, property records, and recent owner-recorded rent activity through the backend. Browser verification covers persistent owner-scoped property/room create and update, tenant assignment, UI rent-charge creation, partial receipt, income/expense, dashboard/audit, cross-owner isolation, refresh, and backend restart. The separate seeded dashboard and renter previews remain mock-only. |
| Owner financial and occupancy reports | IMPLEMENTED / TESTING IN PROGRESS | The connected owner workspace now reads date-filtered financial and occupancy reports from existing owner-scoped records and can download an authenticated CSV report. No report table or permanent report-file storage is used. Backend database execution still requires a responsive isolated PostgreSQL test environment. |
| Renter map, listing search, filters, and room requests | KEEP | Useful prototype discovery flow; listings and interactions use sample data and local frontend state, not current API records. |
| Messages, notifications, and profile/settings screens | KEEP | Existing user-facing prototype screens; this pass found no basis to remove them. Their state is not confirmed as persistent/backend-connected. |
| Authentication and owner authorization | IMPLEMENTED / TESTED | Owner registration/login, cookie sessions, CSRF, shared login throttling, and server-derived owner scope pass local PostgreSQL tests. Password recovery and production configuration remain release blockers. |
| Owner identity and property authorization verification | DEFERRED VERIFICATION WORKFLOW | Longer-term design requirement. Owners may manage private properties before verification. Document collection, uploads, reviewer permissions, storage, retention, and badges remain deferred pending decisions and safeguards. |
| AI assistant, live payments, automated payment verification, and advanced reporting | DEFER | Current assistant and payment interactions are demos; connected providers and production financial workflows are not implemented. |
| Feature removals | REMOVE: none proposed | No clearly unnecessary or safely removable user-facing feature was established by this review. No feature was deleted. |

**Data-flow finding:** The authenticated workspace calls persistent owner-scoped property/room create/update, tenant/assignment, financial, dashboard summary, and receipt-level recent-payment APIs. The connected dashboard applies the selected owner-owned property to room statistics and financial totals, and displays actual receipt dates and net amounts after reversals. The sample owner dashboard and renter discovery experience remain seeded/local mock state; mock preview routes do not call protected APIs. The browser journey confirmed the financial workspace reports API failures without mock-data fallback. Amenity values in the mock prototype are not saved by the authenticated workspace; persistent amenity support requires an approved data contract and additive migration. Renter discovery remains deferred.

### Approved Owner-First MVP Design — 2026-10-24

#### Confirmed direction and approved authentication decisions

- Owner-first scope: persistent property and room management, room availability, minimal tenant assignment, manual rent tracking including partial receipts, expense recording, and an accurate owner dashboard.
- Multiple properties per owner are supported. Tenant information is minimized; do not collect unnecessary personal data.
- Approved account decisions: email/password, self-service owner registration, no email-verification requirement for MVP, server-side cookie-based sessions, seven-day idle timeout, 30-day maximum session lifetime, and CSRF protection. These decisions are confirmed and are not reopened by this design revision.
- Keep latitude/longitude excluded. Defer public renter discovery, maps, messaging, automated payment processing, subscriptions, and advanced AI until the core owner workflow is reliable. Preserve existing useful frontend screens.
- Financial basis: cash-recording basis. Count rent receipts on their received date, non-rent income on its received date, and expenses on their paid date. Display rent charges due separately from cash received. Net cash result = rent receipts + other income received − expenses paid. Never count receipts again as generic income.

#### Approved relational schema (initial schema and migration implemented)

Preserve the agreed core table names:

| Table | Proposed responsibility and relationships |
|---|---|
| `users` | UUID primary key; unique normalized email, password hash, account state and timezone-aware created/updated timestamps. |
| `owners` | UUID primary key; unique FK to `users`; minimal owner profile fields and timestamps. One owner may manage many properties. |
| `properties` | UUID primary key; FK to `owners`; name, address, description, status (`draft`, `active`, `inactive`, `archived`) and timestamps. Coordinates remain excluded. Public visibility is separate and not enabled in this MVP. |
| `rooms` | UUID primary key; FK to `properties`; name/identifier, approved type (`single`, `shared`, `private-bath`, `studio`), `NUMERIC(12,2)` monthly rent, stored `availability_status` (`available`, `reserved`, `maintenance`) and timestamps. Positive rent and property-scoped room-name uniqueness. `occupied` is derived from an active assignment, never stored here. |
| `sessions` | UUID primary key; FK to `users`; unique hash of opaque random token, creation/last-activity/idle-expiry/absolute-expiry/revocation timestamps. Enforce the approved seven-day idle and 30-day maximum lifetimes. |

Additional MVP tables:

| Table | Why it is needed |
|---|---|
| `tenants` | UUID primary key; FK to `owners`; required `full_name`, optional `phone_number`, and timestamps. No tenant login, username, ID, or document field in the MVP. Names are not unique; the same tenant row may be reused across properties of that owner. |
| `room_assignments` | UUID primary key; FKs to `rooms` and `tenants`; start/end dates, agreed `NUMERIC(12,2)` rent, assignment state and timestamps. Preserves history, supports one active assignment per room, and must enforce that tenant and room belong to the same owner. |
| `rent_charges` | UUID primary key; FK to `room_assignments`; required `period` stored as `CHAR(7)` in `YYYY-MM` form with a check for a valid month; required owner-supplied `due_date`, positive `NUMERIC(12,2)` amount, state (`open`/`void`), optional void reason/timestamp and predecessor/replacement self-references, creator and timestamps. A partial unique constraint permits only one non-void charge per assignment/month while preserving voided history. The API never infers the due date. |
| `rent_receipts` | UUID primary key; FK to `rent_charges`; positive `NUMERIC(12,2)` amount, received date/time, recording user FK and explicit `manual` source. Separate rows permit partial receipts. Immutable after creation; not proof of electronic payment. |
| `rent_receipt_reversals` | UUID primary key; FK to `rent_receipts`; positive reversal amount, reason, reversal date/time and recording user FK. Append-only; reversal totals cannot exceed the receipt amount. Supports financial corrections without deleting or editing the original receipt. |
| `income_entries` | UUID primary key; FK to `properties`; positive `NUMERIC(12,2)` amount, received date, category/description, recording user FK, optional void metadata and replacement-entry self-reference, timestamps. Non-rent income only; correction voids the original and creates a linked corrected entry. |
| `expenses` | UUID primary key; FK to `properties`; positive `NUMERIC(12,2)` paid amount, paid date, category/description, recording user FK, optional void metadata and replacement-entry self-reference, timestamps. Cash-basis totals include non-void entries; correction voids the original and creates a linked replacement. |
| `audit_events` | Append-only owner-scoped event metadata for consequential property and financial changes, including charge voids/replacements, receipt reversals, and income/expense corrections; owner FK, actor FK, action, entity reference, timestamp, reason, and minimal change references. Owners may read events for their own records. Broader administrative access is limited to explicitly authorized personnel; no general admin dashboard in the MVP. Verification events are future-only. Do not store credentials, documents, tenant names/phone numbers, or unnecessary personal information. |

Future verification tables, explicitly outside the MVP implementation until separately approved:

- `owner_verification_cases` — owner identity review, separate from account authentication.
- `property_verification_cases` — property-specific authority to manage/list, separate from identity review.
- Evidence metadata/private-storage references and restricted reviewer/audit records only after evidence types, reviewer permissions, storage, retention, deletion, and privacy/legal safeguards are approved. Do not collect or upload documents now.

When verification is later approved, the workflow must distinguish: (1) account authentication, (2) optional owner identity review, and (3) authorization to manage/list each property. Owners may use private management features before either review. Verification decisions are made only by designated reviewers, with recorded decision/review timestamps. No “Verified Owner” badge is awarded until the applicable owner identity and property-authority evidence has been reviewed and approved. Public discovery is deferred; when separately launched, only deliberately published properties with approved required verification may appear publicly, and the displayed status must match the actual decision. Evidence requirements must vary by relevant owner/property circumstances and be assessed against applicable Philippine and local requirements with qualified advice. No documents may be collected until evidence necessity, reviewer permissions, private storage, access logging, retention, deletion, and appeal/re-review rules are approved.

Common schema recommendations: UUID primary/foreign keys; `TIMESTAMPTZ` for event/session timestamps; `DATE` for due dates and paid/received dates; `CHAR(7)` plus a valid-month check for the `YYYY-MM` rental period; PHP amounts stored as exact `NUMERIC(12,2)`, never binary floating point; database constraints for required nonblank tenant names, valid optional phone values, positive amounts, and foreign-key ownership consistency. Index normalized user email uniquely; tenant owner/name lookup (not unique); phone only if needed for owner-scoped search; owner/property foreign keys; assignment date/state; rent assignment/period and due date/state; and audit owner/entity/time lookups. Partial unique indexes or equivalent transactional constraints permit only one active room assignment and one non-void charge per assignment/month, while retaining voided charge history.

#### Relationships and ownership rules

- `users` 1—1 `owners`; `owners` 1—many `properties`; `properties` 1—many `rooms`.
- `owners` 1—many `tenants`; tenant rows may be reused across properties of the same owner and tenant names are not unique. Rooms and tenants have historical `room_assignments`; each room may have at most one active assignment. Enforce that the assigned tenant and room are owned under the same owner.
- `room_assignments` 1—many `rent_charges`; each charge 1—many `rent_receipts`.
- `properties` 1—many `income_entries` and `expenses`.
- Each `audit_events` row belongs to one owner and references the actor and affected record; a property/financial event is visible only within that owner scope. Administrative access beyond the owner is not a general MVP capability.
- Derive owner identity from the authenticated session, never a client-supplied owner ID. Scope every protected query and mutation by owner. Enforce foreign-key consistency and transactional business rules.
- Proposed anti-enumeration behavior: return the same not-found response for missing and non-owned resources. Reviewer-only actions use a distinct least-privileged platform role.
- Occupancy source of truth is decided: the database stores only `rooms.availability_status` (`available`, `reserved`, `maintenance`). The API returns both `availability_status` and effective `status`; effective `status` is `occupied` whenever an active assignment exists, otherwise it equals `availability_status`. Clients display effective `status`; room updates may set only `availability_status`, never `occupied`. Creating an assignment requires a non-maintenance, unoccupied room. Ending an assignment leaves the stored availability state unchanged; the owner can then change it. The response must immediately report the derived effective status.

#### Proposed API contracts (`/api/v1`; private endpoints require an authenticated session)

| Endpoint | Purpose |
|---|---|
| `POST /auth/register`, `POST /auth/login` | Self-service account creation and login; establish cookie session; no MVP email-verification gate. Never return passwords or session secrets in JSON. |
| `POST /auth/logout`, `GET /auth/me` | Revoke current session; return current authenticated owner/account status. |
| `GET/POST /properties`, `GET/PATCH /properties/{id}` | Owner-scoped property list/create/read/update. |
| `GET/POST /properties/{id}/rooms`, `GET/PATCH /rooms/{id}` | Owner-scoped room list/create/read/update including status/rent/type; validate assignment conflicts. |
| `GET/POST /tenants`, `GET/PATCH /tenants/{id}` | List/create/read/update owner-scoped tenant records with required `full_name` and optional `phone_number`; no tenant account. Same tenant may be reused across that owner's properties. |
| `POST /rooms/{id}/assignments`, `GET /assignments`, `PATCH /assignments/{id}` | Start/list/transfer/end an assignment transactionally; prevent concurrent active occupancy. |
| `GET/POST /assignments/{id}/rent-charges` | List/create monthly charges for an explicit `YYYY-MM` period, with a required owner-supplied ISO `due_date`; no automatic recurring generation or inferred due-day. Conflict if a non-void charge already exists for that assignment/month. |
| `POST /rent-charges/{id}/void` | Void an incorrect charge with a required reason; if any receipt remains applied, first reverse it through the receipt reversal workflow. Create a corrected charge linked to the voided charge for the same month. |
| `GET/POST /rent-charges/{id}/receipts` | List/record manual partial or full receipts; validate remaining balance atomically and reject overpayment. |
| `POST /rent-receipts/{id}/reversals` | Append a full or partial reversal with required reason. Enforce that cumulative reversals never exceed the receipt amount. Corrected cash records are new receipts; never edit/delete original receipts. |
| `GET/POST /properties/{id}/income` | List/create non-rent income received. Corrections void the original with reason and create a linked replacement; record both in audit history. |
| `GET/POST /properties/{id}/expenses` | List/create paid expense records. Corrections void the original with reason and create a linked replacement; record both in audit history. |
| `POST /income/{id}/void`, `POST /expenses/{id}/void` | Void an incorrect entry with a required reason; create a corrected replacement through the corresponding create endpoint, linked to the voided entry. |
| `GET /audit-events?entity_type=...&entity_id=...` | List audit events only for records owned by the authenticated owner; filter/paginate results. No general administrative dashboard or broad audit access. |
| `GET /dashboard/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` | Owner-scoped room/occupancy, charges due, rent received, outstanding/overdue, other income, paid expenses, net cash result, period and basis. |

Verification APIs are deferred. If approved later, owner case status/submission and separately authorized reviewer queue/decision endpoints must not expose evidence to ordinary owners or public responses.

Financial history is append-only for consequential changes. A mistaken rent charge is voided with a reason and replaced by a new charge linked to the voided row; a partial unique constraint permits only one non-void charge for that assignment/month while retaining voided history. Each charge's `due_date` is required and explicitly supplied by the owner; it is validated as a real calendar date and stored without deriving a day from the period. No due date is inferred or forced to the first of the month, or constrained to match the rental-period month; the date reflects the owner/tenant rental agreement. A charge is overdue as of a date only when its due date is earlier than that date and its net unpaid balance is positive; outstanding balance includes unpaid amounts on non-void charges whether or not they are overdue. A receipt is never edited/deleted: append a full/partial reversal with reason and actor, then record any corrected receipt as a new row. Reversal creation and balance validation occur in one transaction with the charge locked to prevent concurrent over-reversal or overpayment. A charge cannot be voided while net receipts remain applied; reverse the applied receipts first. Incorrect income/expense entries are voided (not deleted), and corrected entries link to their predecessor. Each consequential event writes an owner-scoped audit event with actor, time, action, reason, and record reference. Owners may inspect their own events; other administrative access requires an explicitly authorized role and is not part of a general MVP admin dashboard. Audit and application logs exclude passwords, session/cookie/CSRF tokens, secrets, document contents, tenant names and phone numbers, and unnecessary request payloads. Only authorized owner actions can correct that owner's data.

Proposed payload/response conventions: reject client-supplied owner IDs; derive ownership from the session. Property create/update accepts name, address fields, description and allowed property status. Room create/update accepts name, approved type, monthly rent and `availability_status` only. Room responses include `availability_status` and effective `status` (`occupied` if assigned, else the stored availability state). Tenant create/update accepts required `full_name` and nullable/omittable `phone_number`; trim surrounding whitespace, reject a blank name after trimming, reject control characters, and cap name length at 200 characters. Do not impose uniqueness on names. If supplied, phone must be a valid international number with an explicit country calling code, normalized to E.164 (maximum 15 digits); do not guess a country code or require a phone number. Tenant responses are private owner-scoped data and are never included in public listing payloads. Assignment accepts tenant/room IDs, start date and agreed rent; charge accepts monthly `period` as `YYYY-MM`, owner-supplied valid ISO `due_date`, and amount; receipt accepts amount and received date; reversal accepts amount and required reason; income accepts amount, received date, category/description; expense accepts amount, paid date, category/description. Responses include generated IDs, timestamps, current state and linked resource IDs where relevant. Serialize monetary amounts as exact two-decimal strings (for example `"1250.00"`), not JavaScript-unsafe floating-point values. The summary labels its basis and period; charges due are identified by supplied due date, cash receipts/income by received date, and expenses by paid date. Outstanding is the unpaid balance on non-void charges as of the requested period end; overdue is the positive unpaid balance for charges whose due date is before the as-of date. Net rent received equals receipts dated in range minus reversals dated in range. Voided entries are excluded from applicable totals.

#### Error handling and security implementation review

- `401` missing/invalid/expired session; `403` authenticated user lacks a platform role (for example reviewer-only action); `404` missing or non-owned resource; `409` duplicate period charge, room-name conflict, active assignment conflict, or receipt conflict; `422` input/business validation failure; generic `500` for server/database failure.
- Return stable, field-safe errors. Never expose SQL, stack traces, secrets, session tokens, or another owner's record existence. Failed writes must not return success.
- Approved session decisions remain fixed. Before implementation, security review the details: password hash algorithm/configuration and password policy; login throttling/account recovery; cookie `Secure`/`HttpOnly`/`SameSite` attributes and deployment proxy/HTTPS assumptions; session rotation, revocation and cleanup; CSRF token mechanism; exact CORS origins; safe logging and generic auth errors. State-changing requests require CSRF protection. HTTPS is required in production.

#### Frontend source of truth

- Use a shared typed API/data layer for owner properties, rooms, tenants, assignments, charges/receipts, income, expenses, owner-readable audit history and dashboard summary. Mutations update/invalidate the same shared records; do not maintain a parallel mock copy in operational owner screens.
- Replace hard-coded totals and seeded data in owner screens only as each API-backed workflow is accepted. Preserve other useful UI in a clearly separated preview/deferred experience.
- Verified current state: property setup calls the demo API; main dashboard, room, tenant, expense and payment screens use seeded/local state; renter search/map/listings and interactions use sample/local state. No end-to-end owner workflow is persistent today.

#### Acceptance tests (required before claiming the workflow works)

1. Create/read/update multiple properties and rooms for one owner; confirm values survive refresh and backend restart.
2. Update room rent/type/availability; verify dashboard, rooms and vacancy UI agree after reload.
3. Assign a tenant; verify effective room `status` becomes `occupied` while stored `availability_status` is unchanged; end/transfer assignment and verify effective status and history. Reject a second active assignment for the same room and any cross-owner assignment.
4. Create tenant with a trimmed nonblank `full_name`; reject blank/overlong/control-character names. Accept omitted/null `phone_number`; accept and normalize valid explicit-country-code numbers; reject malformed numbers. Permit duplicate names for separate tenants, reuse one tenant across the same owner's properties, and prevent access/assignment from another owner.
5. Verify tenant names and phone numbers are absent from public listing responses and application/audit logs; verify another owner's requests cannot read or modify them.
6. Create monthly charge with `period` in valid `YYYY-MM` form and the exact owner-supplied valid `due_date`; reject invalid period/date and missing due date. Reject a duplicate non-void charge for the same assignment/period; void with reason and create a linked replacement; verify history persists and only the replacement contributes due balance.
7. Record multiple partial receipts; verify remaining balance and paid state; reject overpayment atomically, including concurrent receipt attempts.
8. Reverse all or part of a receipt with a reason; verify the original remains, reversal is separately recorded, balance is restored correctly, a corrected receipt can be added, and cumulative reversals cannot exceed the original receipt.
9. Correct income/expense by voiding with a reason and creating a linked replacement; verify the audit trail and that only non-void entries contribute.
10. With fixed date fixtures, assert charges due are grouped by supplied due date; unpaid charges become overdue only after that due date; outstanding remains distinct from overdue. Assert rent receipts net of reversals by event date, non-rent income, expenses paid, and net cash. Assert receipts are not double-counted as `income_entries`.
11. Verify owners can read audit events only for their own property/financial records; unauthorized users cannot list or access them. Any broader audit access is restricted to explicitly authorized personnel; no general admin dashboard exists.
12. With two owners, verify all property/room/tenant/assignment/financial list/read/create/update/correction operations are owner-isolated; guessed foreign IDs do not reveal resource existence.
13. Reject missing, invalid, idle-expired, maximum-age-expired, revoked and logged-out sessions; reject CSRF-invalid writes; verify seven-day idle and 30-day maximum bounds.
14. Verify loading, empty, validation, API/database failure states never appear as successful writes or real mock totals.
15. Later verification tests: private management allowed before verification; no document collection or badge before approval; reviewer-only evidence access; auditable decisions; approved retention/deletion behavior.

#### Proposed implementation order and approval-dependent decisions

1. Finalize the schema and API design, including tenant PII fields, owner-readable audit history, `YYYY-MM` periods, and explicitly supplied due dates.
2. Review the required security safeguards listed above without reopening the approved account/session decisions; include owner-scoped protection and privacy safeguards for tenant contact information and audit events.
3. After explicit approval, implement PostgreSQL connectivity and approved database migrations. No database connection or migration is part of this design task.
4. Implement authentication and owner-level authorization; test cross-owner isolation before storing real private records.
5. Implement persistent property and room management, including updates and derived occupancy.
6. Implement tenant records, room assignments, monthly rent charges, receipts, and reversals.
7. Implement income, expenses, owner-readable audit history, and accurate dashboard summaries.
8. Connect owner-facing screens to one reliable API-backed source of truth; keep other useful/deferred screens separate until approved for integration.
9. Run acceptance tests and verify the complete owner workflow, including persistence across refresh and backend restart.
10. Keep verification-document handling and marketplace features in separate, approval-gated phases. Do not implement document collection, reviewer tooling, badges, public discovery, maps, messaging, automated payments, subscriptions, or advanced AI in this MVP.

**Privacy note:** tenant `full_name` and optional phone number are private, owner-scoped personal information for legitimate property-management contact and identification only. Collect no tenant login or unnecessary identity/document data; do not expose these fields through public listings or to another owner. Apply data minimization, appropriate access controls, notice, retention/deletion decisions, and relevant Philippine Data Privacy Act/NPC requirements. This design is not a legal compliance determination; review actual processing and notices with qualified advice before real tenant data is collected.

**Tenant lifecycle decision — approved and implemented using synthetic data:** require the owner to acknowledge that the tenant privacy notice was communicated, without describing this as tenant consent. Do not encode a fixed retention duration. End assignments separately from profile removal; prevent removal while an assignment is active; retain assignment/financial history; allow archiving and, after a retention review, clear contact identifiers and replace the required display name with a neutral label. Do not collect real tenant data until the notice, retention schedule, lawful basis, and operational privacy contact are finalized.

**Lifecycle implementation authorization:** on 2026-10-24 the owner approved the privacy/lifecycle direction and authorized proceeding with synthetic development records. An additive migration may add `privacy_notice_acknowledged_at`, `archived_at`, and `anonymized_at`; do not change the initial migration. The notice text and retention schedule must still be finalized before real tenant data is collected.

**Survey evidence:** no raw results, respondent counts, or specific findings were found in the repository documentation or available conversation-history searches. Treat previously discussed findings as preliminary until the underlying material is supplied; do not generalize them to the Philippine market.

**Status:** The owner approved the consolidated design and authorized implementation on 2026-10-24. The initial PostgreSQL schema, additive auth/lifecycle/amenity migrations, authenticated APIs, financial APIs, audit, and cash-basis dashboard were verified against disposable local PostgreSQL test databases. Recorded browser evidence verifies registration/login, property/room and amenity edits, tenant assignment, charge creation, partial receipt, income/expense, dashboard/audit, CSRF, refresh/restart persistence, session expiry, and cross-owner isolation. The complete browser workflow remains FAILED as a launch acceptance result because receipt reversal was not browser-tested and the current amenity rerun is BLOCKED by Docker access. Production configuration remains pending. Notice wording and retention schedule must be finalized before collecting real tenant information.

## Current verification audit — 2026-10-24

### Goal 1: End-to-end MVP completion

| Check | Status | Evidence |
|---|---|---|
| Authenticated owner registration, login, logout, invalid login, session expiry | VERIFIED | Recorded Playwright run passed; backend authentication suite passed on disposable PostgreSQL. |
| Property/room creation and updates | VERIFIED | Recorded Playwright run passed field validation, owner-scoped PATCH, refresh, backend restart persistence, and cross-owner denial. |
| Persistent property/room amenities | PASS | Final Playwright run passed create/replace/clear, CSRF rejection, refresh, backend restart persistence, and cross-owner amenity checks through the browser UI. |
| Tenant creation, privacy-notice acknowledgment, assignment, occupancy | PASS | Playwright and backend tests used synthetic data and verified derived occupancy and owner isolation. |
| Rent-charge creation and duplicate-period rejection | PASS | Playwright created the charge through the UI, asserted HTTP 201 and exact JSON, then verified the UI-visible HTTP 409 conflict. |
| Manual receipt and outstanding-balance/dashboard summary | PASS | Playwright verified partial receipt and updated balances/dashboard values. |
| Receipt reversal through the browser and corrected totals | PASS | Playwright verified partial reversal, visible 409 over-reversal handling, full reversal, applied/reversed amounts, restored 8000.00 balance, and net cash reduction to 700.00. |
| Income/expense, audit, API error/retry, refresh and backend-restart persistence | PASS | Final Playwright run passed these checks against the same disposable PostgreSQL database. |
| Complete authenticated owner workflow acceptance | PASS | Final Playwright run passed the supported authenticated owner journey with amenities, receipts/reversals, summaries, persistence, CSRF, session, and cross-owner checks. |

### Goal 2: Production readiness

| Check | Status | Evidence |
|---|---|---|
| Password recovery/account recovery | FAILED | Source and UI explicitly state recovery is unavailable; no recovery token, email delivery, or reset endpoint exists. |
| Authentication, CSRF, owner authorization, throttling, sanitized logs | VERIFIED | Local disposable-PostgreSQL tests and source review verify these implemented controls; this is not a production certification. |
| Dependency vulnerability review | PASS (npm audit) | Targeted direct dev tools are now `vite@8.3.5` and `@vitejs/plugin-react@6.1.2`. With temporary Node `--use-system-ca` and `strict-ssl=true`, `npm.cmd audit --json` exited 0 with 0 info/low/moderate/high/critical findings across 78 dependencies. Python dependency audit was not run, so this does not certify all dependencies secure. |
| Python dependency audit and pytest 9 backend verification | PASS | `pip-audit` 2.10.1 reports 0 vulnerabilities for the installed environment (41 distributions), app manifest (31), and dev manifest (39); `pip check` passes. The financial test now derives report bounds to include the actual charge creation and reversal dates while retaining all assertions. Focused test: 1 passed. Full backend suite with pytest 9.0.3 against disposable PostgreSQL 18: 50 passed, 0 failed, 0 skipped. Alembic reports no model/migration drift. See the 2026-10-25 resolution log. |
| Production configuration and secret provisioning | PENDING | Environment-only configuration exists and fails closed for production origins, but no approved deployment environment, secret manager, or production values were configured or tested. |
| HTTPS, trusted proxy, production CORS and cookie behavior | PENDING | Production cookie settings and explicit CORS allow-list code exist; production domain, HTTPS termination, proxy trust, and live preflight/smoke verification are absent. |
| Persistent PostgreSQL production setup and migration verification | PENDING | Disposable PostgreSQL schema/migrations are tested; no production database, hosted connection, migration run, or operational ownership is verified. |
| Backup/restore and recovery drill | FAILED | No backup/restore procedure or restoration test is present; documentation identifies this as outstanding. |
| Monitoring, alerting, and operational health verification | FAILED | `/health` and structured console logs exist, but no metrics, alerting, log sink, dashboard, or deployment monitoring verification is present. |
| Tenant privacy notice, lawful basis, retention/deletion operations | PENDING | Synthetic-data lifecycle controls exist, but notice wording, privacy contact, lawful-basis analysis, retention schedule, and production procedures remain unresolved. |
| Deployment, staging, rollback, accessibility, and launch smoke verification | PENDING | Local build/lint and disposable tests passed; no staging/production deployment or rollback/smoke verification was performed. |
| Production readiness overall | FAILED | Multiple required checks are FAILED, PENDING, or BLOCKED. Boardly must not be represented as production-ready. |

## Security and Environment Protection

- [x] Never expose `.env` contents or secret values.
- [x] Keep credentials out of source code and documentation.
- [ ] Verify environment files are excluded from Git.
  - Not yet confirmed; the existing `.gitignore` does not explicitly list `.env` entries, so this remains unverified.
- [x] Require approval for sensitive security or privacy changes.
- [x] Never mark untested behavior as verified.

## Final production-readiness audit — 2026-10-25

This section supersedes earlier launch-status rows where they conflict. `VERIFIED` means supported by inspected implementation and/or recorded tests; it does not mean production behavior was exercised. No production services or databases were accessed.

| Requirement | Status | Evidence and remaining work |
|---|---|---|
| Authentication, server sessions, cookie flags, CSRF, owner isolation | VERIFIED | Source uses DB-backed hashed sessions, `HttpOnly`, production `Secure`, `SameSite=Lax`, `__Host-` cookie name, Origin plus CSRF-token checks for unsafe methods, and session-derived owner identity. Backend and browser evidence covers session lifecycle, CSRF rejection and cross-owner denial on disposable PostgreSQL. Production domain/proxy behavior has not been exercised. |
| Password recovery and complete account lifecycle | FAILED | No self-service recovery/reset or account-deletion endpoint/email flow. Password changes revoke sessions; an internal deactivation helper exists, but no complete owner account closure/export process. Recovery is explicitly described in the UI as required before public release. |
| Production environment, HTTPS, cookies, CORS, proxy and secrets | PENDING | Settings fail closed to production cookie mode and empty origins; wildcard CORS is rejected. No deployment environment/domain or secret provisioning exists. Must configure exact HTTPS origins, TLS, `DATABASE_URL`, and a secret-manager value for `BOARDLY_RATE_LIMIT_HMAC_KEY` (minimum 32 bytes), then verify trusted proxy/client-IP behavior. Never put `VITE_*` secrets in the frontend. |
| Persistent production PostgreSQL and migration procedure | PENDING | Schema/migrations have passed on disposable local PostgreSQL only. No persistent hosted database, production access policy, operational owner, or production migration run is established. |
| Backup and restore verification | FAILED | No approved backup schedule/retention or successful restoration drill is evidenced. Choose service retention/PITR, document access and recovery objectives, and restore into an isolated database before launch. |
| Error monitoring, logs and incident diagnosis | FAILED | Backend emits structured safe-field request logs and sanitized database errors; `/health` is a static process response, not a database readiness probe. No retained log/alert service, error monitoring, incident runbook or alert test is configured. |
| Tenant privacy notice, retention, deletion and Philippine requirements | PENDING | UI requires fictional records and says the checkbox acknowledges communication, not tenant consent. Tenant archive/anonymization controls exist, but approved notice, purposes/lawful-basis analysis, contact, retention schedule, deletion workflow and legal review are absent. Obtain qualified Philippine privacy review; check applicable DPA/NPC obligations before real tenant data. |
| JavaScript dependency audit | VERIFIED | Reran `npm.cmd audit --json` on 2026-10-25 using process-scoped Node system-CA support; exit 0, 78 dependencies, 0 vulnerabilities at all severities. TLS verification remained enabled. |
| Python dependency audit | VERIFIED | Reran pip-audit on 2026-10-25: installed `Backend/.venv` packages via temporary audit environment `--path`, `Backend/Requirements.txt`, and `Backend/Requirements-dev.txt`; all reported no known vulnerabilities. The first attempt hit a protected default cache path; rerunning with cache under the temporary audit directory completed. Earlier `pip check` passed; no dependencies changed in this audit. |
| Frontend build, backend tests and browser E2E | VERIFIED | Most recent recorded checks: frontend build/typecheck/lint and owner browser E2E passed on 2026-10-24; after the financial fixture date correction, backend suite passed 50, failed 0, skipped 0 using pytest 9.0.3 on disposable PostgreSQL on 2026-10-25. These test/build checks were not rerun for this audit; no application source or dependency changes occurred since their evidence (the prior test fixture and documentation are uncommitted). |
| Deployment rollback and recovery procedure | PENDING | No staging deployment, release/rollback procedure or recovery rehearsal is evidenced. Define deploy ordering, migration compatibility/backup gate, rollback criteria and tested restoration path before production. |
| Production readiness overall | FAILED | Account recovery/lifecycle, privacy decisions, persistent production data, backup/restore, monitoring and deployment recovery remain unresolved. Do not launch publicly or enter real tenant data. |

### Prioritized launch checklist

1. Approve and implement account recovery and account closure, including session revocation and support ownership.
2. Finalize tenant privacy notice, purposes and legal basis, privacy contact, retention, access/correction/deletion procedures, and obtain qualified Philippine legal/privacy review.
3. Select hosting, production-like preview/staging and persistent PostgreSQL; keep synthetic data in preview. Approve domain, exact CORS origins, trusted-proxy behavior and secret provisioning.
4. Establish persistent database access controls, migration release procedure, backup/retention and a successful isolated restore drill.
5. Configure retained operational logs, error monitoring, alerts, database-aware readiness, incident handling and session/security-record cleanup scheduling.
6. Deploy a restricted staging/preview, run migration and authenticated smoke/E2E checks, verify cookie/CORS/TLS behavior, then rehearse rollback/recovery.
7. Re-run launch checks against the release candidate and review privacy/security operations before any public release.

Public renter discovery, maps, messaging, automated payments, subscriptions, and advanced AI are deferred product work; none is a dependency for the owner-only preview plan below. They become launch requirements only if included in the approved initial public scope.

### Proposed preview architecture (not deployed)

- Recommended: Vercel Preview for the existing static React/Vite frontend; a separate Render Python web service running the existing FastAPI application; and a paid managed PostgreSQL database in the same Singapore region/private network as the API. Use synthetic-only data and separate preview and production databases.
- Use stable custom preview origins (for example, `preview.<owned-domain>` and `api-preview.<owned-domain>`) or a Vercel same-origin `/api/*` rewrite. The frontend currently falls back to `http://localhost:8000`, so set `VITE_API_BASE_URL` for preview. Direct cross-site Vercel-to-Render requests may not carry the current `SameSite=Lax` session cookie; do not solve that by weakening cookie policy. Prefer same-site subdomains or a same-origin proxy, exact CORS allow-list, credentials enabled, and no caching of authenticated API responses.
- Backend-only secrets: `DATABASE_URL` and a generated `BOARDLY_RATE_LIMIT_HMAC_KEY`; set `BOARDLY_ENV=production` and the exact `BOARDLY_CORS_ORIGINS` in the backend host. `VITE_API_BASE_URL` is public build configuration, never a credential. Do not trust forwarded client-IP headers until proxy trust is explicitly configured and tested.
- Run Alembic as a controlled one-off release step against the target database after a backup/compatibility check and before routing traffic; do not make every app worker migrate on startup. Verify `alembic check` and application smoke tests against staging.
- Alternative: Vercel Python/FastAPI functions with an external managed PostgreSQL provider (for example, Neon) can reduce separate-service management, but first validate runtime compatibility, function timeouts/connection pooling, region alignment, database connection limits, backups and pricing. It is not configured or validated here.
- Pricing to investigate (official pages checked 2026-10-25; recheck before purchase): Vercel Pro lists $20/user/month with usage credit; Hobby is limited to personal, non-commercial use. Render's published small-business example estimates a paid web service plus basic PostgreSQL from about $13/month before storage/usage/tax; Render lists PostgreSQL storage separately. Render free PostgreSQL expires after 30 days and has no backups, so it is unsuitable for a durable preview or production database. Confirm included backup/PITR retention, egress, regional availability, custom-domain, bandwidth and tax costs for selected plans.

References: [Vercel preview environments](https://vercel.com/docs/deployments/environments), [Vercel rewrites](https://vercel.com/docs/routing/rewrites), [Vercel pricing](https://vercel.com/pricing), [Vercel Hobby limits](https://vercel.com/docs/plans/hobby), [Render regions](https://render.com/docs/regions), [Render PostgreSQL](https://render.com/docs/databases), [Render free services](https://render.com/docs/free), [Render hosting cost example](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses), [NPC data subject rights](https://privacy.gov.ph/data-subject-rights/), [NPC Data Privacy Act IRR](https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/).

## Preview deployment plan refinement — 2026-10-25 (planning only)

### Repository facts and proposed changes

- Worktree at inspection: pre-existing modifications remained in `Backend/tests/test_financial_api.py`, this checklist, and the progress log. No source, dependency, migration or Git history changes were made. Deployment must use an owner-reviewed Git commit; a Git-connected provider will not deploy uncommitted local edits. Do not bundle the existing test/doc modifications unless separately reviewed.
- Vite is configured with the React plugin; `npm run build` emits `dist`. No `vercel.json` exists. Backend ASGI entry point is `Backend/app/main.py` (`app.main:app`). There is no `render.yaml` or Dockerfile. The frontend currently defaults API requests to `http://localhost:8000` outside an explicitly set `VITE_API_BASE_URL`.
- Proposed frontend code change: in `src/features/auth/api.ts`, use the relative empty base URL in deployed builds while retaining `http://localhost:8000` in Vite dev, e.g. `import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? 'http://localhost:8000' : '')`. Keep the environment override available; it is public configuration, never a secret.
- Proposed Vercel project rewrite in a new `vercel.json`: rewrite `/api/:path*` to `https://<RENDER_PREVIEW_SERVICE>.onrender.com/api/:path*`. Use a stable branch Preview alias for the demo and allow only that exact HTTPS origin. Do not share commit-specific preview links whose origin is not in the backend allow-list. Vercel's external rewrites proxy to an origin; validate Set-Cookie forwarding and ensure authenticated API responses are never cached.
- Proposed backend readiness change: keep `/health` as liveness, and add `/ready` that runs a trivial database query and returns only generic healthy/unavailable status. Configure Render to check `/ready`; migrations must finish before the app becomes ready. Current `/health` is static and does not check PostgreSQL.
- Python manifests use open-ended version constraints and there is no Python lockfile. Before deployment, pin the runtime to the tested **Python 3.14.7** and produce a reviewed, reproducible runtime lock with hashes; install only `Backend/Requirements.txt` runtime dependencies, not `Requirements-dev.txt`. Render currently defaults to Python 3.14.8 for newly created services but supports released versions; verify wheels and rerun checks using 3.14.7 before deployment.
- Database driver: installed dependency is `psycopg[binary]`, not psycopg2. Set the secret in SQLAlchemy-compatible form `postgresql+psycopg://<USER>:<URL_ENCODED_PASSWORD>@<INTERNAL_HOST>:5432/<DATABASE>` (adjust only the URL scheme of the provider's internal URL while preserving its encoded credentials), so both the application and `migrations/env.py` use the installed psycopg 3 driver. Never print the populated URL. An alternative is a small normalization change in both database engine setup and Alembic config if we want to accept provider-native URL schemes automatically.
- Existing Alembic chain has a base plus four additive revisions and current head `f4d2a7c91b60`; migration checks passed on disposable local PostgreSQL. Proposed Render pre-deploy command: `python -m alembic upgrade head`, working directory `Backend`, with the preview database URL. Do not put migrations in app startup. For a safer role split, a later approved code/config change can provide a DDL-only migration credential and DML-only runtime credential; for the smallest isolated preview, a dedicated preview database role may own only that preview database. Never reuse a production credential/database.

### Service setup, environment and request flow

| Service | Dashboard/build setup | Variables (names and placeholders only) |
|---|---|---|
| Vercel frontend | Connect approved Git repo/branch; Root Directory `.`; framework Vite; build `npm run build`; output `dist`; use Preview environment only and a stable branch alias. | No required secret. Optional `VITE_API_BASE_URL=<same-origin path or blank>`; recommended frontend default uses relative requests and the rewrite. Any `VITE_*` value is public in the built JavaScript. |
| Render FastAPI | New paid Python Web Service, Root Directory `Backend`, Singapore; build `pip install --require-hashes -r Requirements.lock` after lockfile creation (or current `pip install -r Requirements.txt` only for a first compatibility build); start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`; pre-deploy `python -m alembic upgrade head`; health path `/ready`. | `BOARDLY_ENV=production` (only supported secure setting; preview is still isolated by services/database), `BOARDLY_CORS_ORIGINS=https://<STABLE_VERCEL_PREVIEW_ALIAS>`, `BOARDLY_RATE_LIMIT_HMAC_KEY=<independent-random-secret-at-least-32-bytes>`, `DATABASE_URL=<preview-only-internal-PostgreSQL-URL-using-postgresql+psycopg-scheme>`, and `PYTHON_VERSION=3.14.7`. Render supplies `PORT`. |
| Render PostgreSQL | New paid PostgreSQL in the same Singapore region/workspace; preview-only database and credentials; do not enable broad external access when the backend can use the internal URL. | Provider-managed connection details stay in Render. Only the preview service receives `DATABASE_URL`; do not put it in Vercel, Git, browser code, or logs. |

Browser request flow: Vercel origin → same-origin `/api/*` rewrite → Render FastAPI → private same-region PostgreSQL connection. The existing backend then sees the exact stable Vercel `Origin`; its allow-list and unsafe-method Origin + CSRF checks remain enabled. Browser fetch already uses `credentials: 'include'` and sends `X-CSRF-Token`. The backend sets `__Host-boardly_session; Secure; HttpOnly; SameSite=Lax; Path=/` with no Domain. Same-origin proxying keeps this cookie first-party and avoids weakening `SameSite`; verify the proxy preserves Set-Cookie, cookie host/path, CSRF rejection, login/logout, and owner isolation before sharing the preview.

If instead using direct Vercel-to-Render browser requests, provide two stable custom HTTPS subdomains under the same registrable domain (e.g. `preview.<owned-domain>` and `api-preview.<owned-domain>`), exact CORS/Origin allow-list, credentials, and DNS setup. Default `vercel.app` and `onrender.com` hosts are cross-site; the existing `SameSite=Lax` cookie will not work for cross-site fetch. Do not set `SameSite=None` as a shortcut. The same-origin rewrite is preferred to avoid domain expense and this cookie issue.

### Provisioning and operations sequence (requires later approval)

1. Owner selects the Git provider/repository, preview branch, Vercel account/team, Render workspace, approved service access, and whether a stable Vercel branch alias is acceptable. If this is a business/commercial project, budget Vercel Pro; Hobby terms restrict use to personal/non-commercial projects.
2. Create Vercel project and Render service/database only after separate spending approval. Create the paid PostgreSQL first, keep external access disabled/restricted, and confirm its region, storage, recovery window, TLS behavior and deletion/export process. No production account or database is involved.
3. Set up variables above in their respective dashboards. Generate a preview-only HMAC secret via the provider's secret generator/password manager. Keep secrets out of logs, source control, frontend build config and progress docs.
4. Apply migrations once with the one-off/pre-deploy command. Validate Alembic state and `/ready`, then run authenticated synthetic-data smoke checks (registration/login, cookie attributes, CSRF rejection, owner isolation, property/tenant/financial CRUD, logout). Use fake names, phone numbers, addresses and amounts only.
5. Use Render structured stdout logs and request IDs for preview diagnosis; add platform service/database availability alerts if supported by the selected workspace. Current logs exclude request bodies/secrets. Before each schema change, create/export a database recovery point and record the matching app deployment. Render's service rollback does not automatically undo database schema changes; prefer additive migrations, never auto-run downgrade, and restore to a separate database then repoint the preview if recovery is needed.
6. Keep registration/tenant forms in preview synthetic-only. Existing UI contains a tenant-data disclaimer but does not technically prevent entry of real data. If invite-only access is required, Vercel preview protection by itself is insufficient because the Render API origin remains directly reachable; add and test a backend-side access gate or an equivalent approved boundary before sharing outside a trusted group.

### Preview-only deferrals versus public launch requirements

For a restricted synthetic-data preview, password recovery/account deletion, final tenant notice/retention decisions, production backups, full incident response and production rollback drills can remain unimplemented if only disposable test accounts and fictional records are used, preview access is limited appropriately, and the owner accepts that accounts/data may be lost. The preview still needs an isolated persistent database, secure session/CSRF/CORS behavior, migration checks, practical log access, a manual database export/restore path, rollback instructions, and a clear “test only; fictional data” notice.

Before public launch or real data, recovery/account lifecycle, approved privacy notice and retention/deletion procedures with qualified Philippine review, production configuration and trusted-proxy design, access-controlled durable PostgreSQL, tested backups/restores, monitoring/incident response, database-aware health, tested rollback/recovery, and complete release/security/privacy smoke tests remain mandatory. No public renter discovery, maps, messaging, payments, subscriptions or AI are required for the owner preview unless separately added to launch scope.

### Costs, external accounts and risks

- Current planning estimate (USD, recheck at purchase): Vercel Pro **$20/month** with $20 included usage credit; Render's July 2026 example for an always-on Starter web service plus Basic 256 MB PostgreSQL is about **$13/month before storage, bandwidth, usage and tax**. Approximate starting total: **$33/month plus variable costs/tax**. Vercel Hobby is $0 but is restricted to personal/non-commercial use. Render free Postgres expires after 30 days and has no managed logical backups, so it does not meet the persistent preview requirement. Paid Postgres PITR recovery windows currently vary by Render workspace plan (3 days Hobby workspace, 7 days Pro+); verify the selected tier and exports before relying on it.
- Required external accounts: existing Git host with repository access, Vercel, Render, and optional domain registrar only if direct custom subdomains are chosen. No account/service has been connected or created. Additional charges may include storage, bandwidth/egress, additional seats, taxes, backup retention, and a domain.
- Main risks: current Python dependency constraints permit future resolver drift; no database-aware health route exists; direct Render host can bypass the Vercel URL and registration is available, so synthetic-only data and backend-origin access policy matter; per-source login throttling behind a reverse proxy may see an aggregated proxy address because forwarded headers are intentionally not trusted; preview is not a production environment; backups and schema rollbacks need explicit handling.

References checked 2026-10-25: [Vercel Vite setup](https://vercel.com/docs/frameworks/frontend/vite), [Vercel preview environments](https://vercel.com/docs/deployments/environments), [Vercel rewrites](https://vercel.com/docs/routing/rewrites), [Vercel price and terms](https://vercel.com/pricing), [Vercel Hobby terms](https://vercel.com/legal/terms), [Render FastAPI deployment](https://render.com/docs/deploy-fastapi), [Render pre-deploy migration commands](https://render.com/docs/deploys), [Render Python versions](https://render.com/docs/python-version), [Render regions/private networking](https://render.com/docs/regions), [Render Postgres connection URLs](https://render.com/docs/postgresql-creating-connecting), [Render Postgres backups](https://render.com/docs/postgresql-backups), [Render cost example](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses).

### Deployment preflight verification â€” 2026-10-25 (read-only)

- Git status at preflight: branch `main` tracks `origin/main`; modified tracked files are `Backend/tests/test_financial_api.py`, this checklist, and `docs/Boardly_Progress_Log.md`. No untracked non-ignored files were reported. Ignored local artifacts include `.env` (not opened), Python virtual environments/caches, `node_modules/`, `dist/`, and `debug.log`; `.obsidian/` is tracked and clean. All existing work was preserved; no commit, push, reset, stash, discard, or code/config edit occurred.
- Current frontend/backend path review: frontend API calls use `/api/v1/...`, `credentials: 'include'`, and `X-CSRF-Token`; FastAPI has matching API routes. Unsafe authenticated methods validate exact configured `Origin` plus the stored CSRF digest. Production session cookie is `__Host-boardly_session` with Secure, HttpOnly, SameSite=Lax, Path=/, and no Domain. A Vercel external rewrite `/api/:path*` -> `https://<render-service>/api/:path*` preserves path shape and same-origin browser semantics in principle. Official Vercel docs describe external rewrites as reverse proxies and say rewrite caching is off by default. Actual Set-Cookie, Origin, CSRF, OPTIONS, and no-cache behavior remain unverified until an approved preview integration test; no live rewrite was configured.
- Access model finding: current demo/API is **publicly reachable if deployed without protection**. Owner registration is open; Vercel does not protect Render's public service URL. Recommended preview model is invite-only: Vercel Deployment Protection (Vercel Authentication for designated Vercel users, or password protection) plus a separately implemented backend-side preview gate that restricts registration and authentication to an approved invite/allowlist and denies direct Render-origin access to non-invited users. Do not treat CORS, a hidden frontend route, or Vercel-only protection as backend access control. That backend security change requires a separate approval and implementation/test before sharing externally.
- Database separation: preview requires its own persistent Render PostgreSQL instance/database and credentials. It must be distinct from the disposable local test DB/container (`boardly_test` / dated test containers) and any future production database/account/credentials. Only generated synthetic records may be entered. No database was created or connected in this preflight.
- Current official pricing checked 2026-10-25: Vercel Pro is $20/user/month and includes $20 usage credit; Hobby is personal/non-commercial only. Vercel Password Protection is an additional $20/month per protected project on Pro; Vercel Authentication itself is available without that add-on, but requires permitted Vercel users. Render's July 2026 published estimate for an always-on Starter web service plus Basic 256 MB PostgreSQL is about $13/month before storage/bandwidth growth and tax; Render paid PostgreSQL has PITR (3 days on Hobby workspace, 7 days Pro+), while Free has no recovery capability. Planning range: about **$33/month** using Vercel Pro + Render baseline with Vercel Authentication; about **$53/month** with Vercel Password Protection; plus variable usage/storage/egress/tax and any seat/domain charges. Confirm chosen Render plan, actual database storage minimum, region, workspace tier and current invoice preview before resource creation. Pricing pages can change.
- Rollback/recovery: switch Vercel traffic/alias back to the last known-good frontend and Render service deploy to last known-good code. This does not reverse schema changes. Use additive/compatible migrations; before migration, make a logical export or rely on paid PITR window; restore PITR to a new database, validate it, then repoint only the preview service. Never downgrade or delete the original database as the first recovery action. Rollback/restore drill is not performed; migration safety and export/restore remain unverified.
- Exact changes remain proposals only: add `vercel.json` API rewrite; change `src/features/auth/api.ts` production API base default to same-origin while keeping local Vite localhost; add backend DB-aware `/ready` while retaining static `/health`; implement approved invite-only backend boundary; pin/review Python version and hashed runtime lock; configure Render service root/build/start/pre-deploy migration/health settings; configure exact `BOARDLY_CORS_ORIGINS` and backend-only preview `DATABASE_URL`, `BOARDLY_RATE_LIMIT_HMAC_KEY`, `BOARDLY_ENV`, and Python version; create isolated preview DB; set Vercel preview environment/build/output, access protection and branch/origin. No such changes were applied.
- Official current references rechecked: [Vercel external rewrites](https://vercel.com/docs/routing/rewrites), [Vercel pricing](https://vercel.com/pricing), [Vercel Deployment Protection and add-on pricing](https://vercel.com/docs/deployment-protection), [Render FastAPI deployment](https://render.com/docs/deploy-fastapi), [Render health checks](https://render.com/docs/health-checks), [Render migrations/pre-deploy](https://render.com/docs/deploys), [Render Postgres recovery](https://render.com/docs/postgresql-backups), [Render current pricing](https://render.com/pricing), [Render July 2026 cost example](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses).
- Status: preflight **complete, read-only except this checklist/log entry**. Preview deployment is not authorized yet; no external service was connected, no resource or deployment was created, and no secret or `.env` content was accessed. Before deployment work, owner approval is required for the paid spend ceiling/plan and the concrete invite-only backend security boundary, followed by explicit deployment authorization.
