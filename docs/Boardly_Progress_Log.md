# Boardly — Progress Log

## Session 2026-10-19 01:33:23 +08:00

- Current phase: Project tracking and approval-gate maintenance
- Tasks attempted:
  - Inspected the existing checklist and project state.
  - Verified the repo structure and the active implementation status.
  - Confirmed that the progress log file did not exist.
  - Confirmed that no .env file contents were read or exposed.
- Tasks completed and verified:
  - Existing checklist reviewed and validated.
  - Current project status assessed against the verified repo state.
  - Checklist updated to reflect the actual state of work.
  - Progress log created for ongoing tracking.
- Tests run and actual results:
  - No application tests were run during this planning-only tracking update.
  - Result: NOT RUN
- Files changed:
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md)
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md)
- Blockers and unresolved decisions:
  - The project still requires implementation approval before any code changes begin.
  - Security/privacy/auth decisions remain pending explicit approval where required.
  - `.env` exclusion from Git is not confirmed from the existing `.gitignore` file, so environment-file protection remains a verification item.
- Approvals received or still required:
  - Approval received to create/update the tracking files.
  - Feature implementation approval still required before code changes.
- Recommended next action:
  - Await explicit approval for implementation of the first approved feature: Owner Property and Room Creation.

## Session 2026-10-19 01:35:29 +08:00

- Current phase: First-feature implementation and validation
- Tasks attempted:
  - Implemented the demo property and room API in the FastAPI backend.
  - Added a frontend property-and-room setup panel to the owner dashboard.
  - Validated local build and API behavior.
- Tasks completed and verified:
  - Frontend build passed with `npm run build`.
  - Backend health endpoint passed with `Invoke-RestMethod` against `http://127.0.0.1:8000/health`.
  - Property creation endpoint passed with a live POST request.
  - Room creation and room listing passed with live POST and GET requests.
  - Frontend feature wiring was validated by successful TypeScript build.
- Tests run and actual results:
  - `npm run build` -> PASS
  - `npm run lint` -> PASS with warnings, no errors
  - `Invoke-RestMethod -Uri 'http://127.0.0.1:8000/health'` -> PASS
  - Property POST + GET -> PASS
  - Room POST + GET -> PASS
- Files changed:
  - [Backend/app/main.py](../Backend/app/main.py)
  - [src/app/App.tsx](../src/app/App.tsx)
  - [src/features/properties/OwnerPropertySetup.tsx](../src/features/properties/OwnerPropertySetup.tsx)
- Blockers and unresolved decisions:
  - PostgreSQL schema, migrations, and persistent DB storage are not yet implemented.
  - This is a prototype owner-demo API, not a production auth or production database implementation.
  - A full production approval gate remains required before production deployment or auth changes.
- Approvals received or still required:
  - Implementation approval was received for the owner property and room feature scope.
- Recommended next action:
  - Continue with the remaining PostgreSQL-backed implementation and auth review only after explicit approval for the next phase.

## Session 2026-10-19 01:49:48 +08:00

- Current phase: PostgreSQL schema and auth-model design (planning only)
- Tasks attempted:
  - Reviewed the existing project architecture and backend/frontend state.
  - Reviewed Boardly architecture documentation and the current project structure.
  - Defined the design scope for the owner property and room flow without implementing any production code.
- Tasks completed and verified:
  - Verified that the current codebase is a frontend prototype plus minimal FastAPI backend, not yet a production database-backed system.
  - Verified the project does not yet include persistent PostgreSQL configuration or authentication flow.
  - Prepared the PostgreSQL schema and auth design proposal for the owner property and room flow.
- Tests run and actual results:
  - No application code changes or DB provisioning were performed.
  - Result: NOT RUN
- Files changed:
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md)
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md)
- Blockers and unresolved decisions:
  - PostgreSQL credentials, environment setup, and live DB access remain intentionally unrequested and not used.
  - Authentication method selection requires explicit product approval.
  - Privacy and retention decisions for owner data require review before public deployment.
- Approvals received or still required:
  - Design approval requested before implementation.
- Recommended next action:
  - Wait for explicit approval before implementing the approved database/auth design.

## Session 2026-10-19 02:12:01 +08:00

- Current phase: MVP validation and property-flow cleanup
- Tasks attempted:
  - Verified that the approved MVP decision excludes latitude and longitude from property creation.
  - Removed the coordinate fields from the backend property model and frontend form payload.
  - Re-ran project checks to confirm the cleanup did not break the frontend build.
- Tasks completed and verified:
  - Property creation request model updated to remove latitude and longitude.
  - Frontend property form and payload updated to match the approved MVP scope.
  - Frontend production build passed with `npm run build`.
  - Backend Python syntax compiled successfully with `python -m compileall Backend/app`.
- Tests run and actual results:
  - `npm run build` -> PASS
  - `python -m compileall Backend/app` -> PASS
  - Live FastAPI endpoint smoke test -> NOT RUN
  - Reason: the current environment does not have the backend runtime dependencies installed (`fastapi`, `uvicorn`).
- Files changed:
  - [Backend/app/main.py](../Backend/app/main.py)
  - [src/features/properties/OwnerPropertySetup.tsx](../src/features/properties/OwnerPropertySetup.tsx)
- Blockers and unresolved decisions:
  - The backend runtime environment is not currently restored, so live endpoint testing remains blocked.
  - No `.env` files or secrets were read or exposed during this work.
- Approvals received or still required:
  - Approval was already given for the MVP removal of latitude and longitude.
  - No further code changes were authorized beyond the approved feature cleanup.
- Recommended next action:
  - Restore the backend Python environment or approve the next implementation step before proceeding with live API verification.

## Session 2026-10-19 02:14:00 +08:00

- Current phase: Backend environment restoration and endpoint verification
- Tasks attempted:
  - Inspected [Backend/requirements.txt](../Backend/requirements.txt) and the backend entry point.
  - Confirmed the required dependencies are `fastapi` and `uvicorn[standard]`.
  - Created a local project virtual environment in [./.venv](../.venv) and installed the project-defined backend dependencies only.
  - Started the FastAPI app in the restored environment and verified the `/` and `/health` endpoints live.
- Tasks completed and verified:
  - Dependency restoration completed successfully from the existing project requirements file.
  - A local env was successfully created and used for runtime verification.
  - Live `/` endpoint responded successfully.
  - Live `/health` endpoint responded successfully.
- Tests run and actual results:
  - `python -m venv .venv` -> PASS
  - `..\.venv\Scripts\python -m pip install -r .\Backend\requirements.txt` -> PASS
  - `..\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 61870` -> PASS
  - `python -c "import json, urllib.request; base='http://127.0.0.1:61870'; print(json.loads(urllib.request.urlopen(base + '/').read().decode())); print(json.loads(urllib.request.urlopen(base + '/health').read().decode()))"` -> PASS
- Files changed:
  - [Backend/requirements.txt](../Backend/requirements.txt) was used as-is; no edits were made.
  - Local environment folder [.venv](../.venv) was created for the backend runtime only.
- Blockers and unresolved decisions:
  - Port 8000 and 8001 were already occupied by existing local listeners, so verification was performed on an available ephemeral port instead.
  - This is environment restoration only; it is not production readiness, database connectivity, or security certification.
- Approvals received or still required:
  - No additional approval was required for this restoration-and-verification task.
- Recommended next action:
  - Proceed only with the next explicitly approved backend step or keep the environment ready for the next feature gate.

## Session 2026-10-19 02:18:05 +08:00

- Current phase: MVP validation and property-flow cleanup
- Tasks attempted:
  - Reviewed the property setup flow in [src/features/properties/OwnerPropertySetup.tsx](../src/features/properties/OwnerPropertySetup.tsx).
  - Checked how property/room data is stored and passed through the frontend.
  - Identified inconsistencies with the approved MVP design and ran the project validation commands.
- Tasks completed and verified:
  - Confirmed the frontend property flow still met the approved MVP scope after removing latitude and longitude.
  - Added the missing `archived` property status option to align the form with the approved model.
  - Reworked the property-fetch state update pattern to avoid the React effect-state warning in the property setup component.
  - Frontend build passed with `npm run build`.
  - Frontend lint passed with warnings only; no lint errors were reported.
- Tests run and actual results:
  - `npm run build` -> PASS
  - `npm run lint` -> PASS (warnings only)
- Files changed:
  - [src/features/properties/OwnerPropertySetup.tsx](../src/features/properties/OwnerPropertySetup.tsx)
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md)
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md)
- Blockers and unresolved decisions:
  - The remaining lint warning is a React effect-state pattern warning in the property setup component; it does not block the build, but it is a non-blocking cleanup item.
  - The project still does not include real PostgreSQL, authentication, or production security implementation.
  - No `.env` files or secrets were accessed.
- Approvals received or still required:
  - The property-flow cleanup is consistent with the already-approved MVP and did not require a new design decision.
- Recommended next action:
  - Continue only with the next explicitly approved phase, keeping the work limited to the approved feature scope.

## Session 2026-10-19 02:23:21 +08:00

- Current phase: Documentation handoff and transition
- Tasks attempted:
  - Reviewed the current project state, architecture docs, and verified checks.
  - Created a handoff document for the next AI assistant to continue Boardly work without losing project context.
  - Updated the checklist and progress log to reflect the verified project state and pending next work.
- Tasks completed and verified:
  - Confirmed the actual repository state and current project stack from source and docs.
  - Documented verified results from the build, syntax validation, and live FastAPI endpoint checks.
  - Recorded current feature scope, approved MVP decisions, remaining work, and security restrictions.
  - Added the handoff file for the next assistant.
- Tests run and actual results:
  - `npm run build` -> PASS
  - `python -m compileall Backend/app` -> PASS
  - FastAPI `/` and `/health` live checks -> PASS on port 61870
- Files changed:
  - [docs/BOARDLY_HANDOFF.md](./BOARDLY_HANDOFF.md)
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md)
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md)
- Blockers and unresolved decisions:
  - PostgreSQL persistence and real auth/session implementation remain pending and blocked by the required architecture and security approval flow.
  - No `.env` file or secret values were accessed.
- Approvals received or still required:
  - The documentation handoff is aligned with the approved design and did not require a new implementation approval.
- Recommended next action:
  - The next assistant should begin with the next approved backend milestone: replacing the in-memory demo property/room flow with the real PostgreSQL-backed schema and ownership model while keeping the MVP decisions unchanged.

## Session 2026-10-23 — MVP validation and safe property-flow cleanup

- Current phase: MVP validation and property-flow cleanup
- Review findings:
  - The owner property setup component reads and writes property/room records through the FastAPI demo API.
  - The API stores records in process memory and uses the `X-Owner-Id` demo header; it is not persistent storage or production authentication.
  - The main owner dashboard, rooms, tenants, rent, expenses, and financial summaries use seeded/local frontend state separate from the API-backed setup component.
  - Renter discovery uses sample listings and local frontend interactions, not current API property/room records.
  - The frontend contains useful owner and renter prototype features. No clearly unnecessary or safely removable user-facing feature was identified; no feature was removed.
- Tasks completed:
  - FastAPI structured validation errors are now displayed instead of falling back to a generic message.
  - Property-list loading, request failure, and confirmed empty-list states are now distinguished.
  - Removed the synchronous effect-state pattern that produced an Oxlint warning; async state updates are guarded against updates after unmount.
  - Recorded KEEP, FIX, DEFER, and REMOVE classifications and the data-flow limitation in the implementation checklist.
- Files changed:
  - [src/features/properties/OwnerPropertySetup.tsx](../src/features/properties/OwnerPropertySetup.tsx) — clearer API error reporting and explicit loading/error/empty states.
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md) — current feature classification, validation results, and approval-gated follow-up.
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md) — this verified review record.
- Tests and checks run during this session:
  - `npm run build` -> PASS
  - `npm run lint` -> PASS with no warnings after the cleanup.
  - Automated frontend test suite -> NOT RUN; no test script or matching frontend test files were found.
  - Live property/room API workflow -> NOT RUN during this session.
- Approval and scope:
  - No features were deleted and no database, authentication, session, or security configuration was changed.
  - Connecting the API-backed property/room records to owner dashboard, vacancy, and renter-discovery screens is a material user-facing data-flow change and is pending explicit owner approval.
- Blockers and remaining risks:
  - Property/room records are in-memory only and may be lost when the backend process restarts.
  - The demo owner header is not real authentication or production authorization.
  - API-created properties and rooms do not currently update the separate dashboard and renter sample data.
  - PostgreSQL, real authentication, and secure multi-owner operation remain unimplemented and outside this task's scope.
- Recommended next action:
  - Obtain approval for the API-to-dashboard/listing integration scope, then define acceptance criteria and tests before changing those screens. Keep PostgreSQL and authentication as separate approved milestones.

## Session 2026-10-23 — Revised owner-first MVP design (planning only)

- Working direction received:
  - The owner-first MVP is the current working direction: secure owner accounts, persistent property/room management and availability, minimal tenant assignment, manual rent records, and accurate owner financial summaries.
  - Public renter discovery integration, maps, messaging, advanced AI, automated payments, subscriptions, and advanced analytics are deferred for this scope. Existing useful UI is to be preserved unless a removal is separately approved.
- Repository evidence reviewed:
  - [Requirements.md](./Requirements.md), [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md), [Architecture.md](./Architecture.md), [System_Architecture.md](./System_Architecture.md), [BOARDLY_HANDOFF.md](./BOARDLY_HANDOFF.md), the current checklist, frontend property setup/dashboard, and FastAPI entry point.
  - The current API supports in-memory property/room list/get/create operations. It has no update endpoints, persistence, real authentication, tenant/rent/income/expense records, or owner/property verification workflow.
  - The frontend property setup API state is separate from the owner dashboard's seeded/local state. Financial figures and renter listings are not API-backed.
  - PostgreSQL is the documented production target, but no database was connected and no migration/schema was created.
- Survey evidence:
  - The project documentation contains the product problem statements and requirements but no raw survey results, respondent counts, or findings.
  - Available session-history searches did not retrieve the earlier survey results. Any survey findings previously discussed are therefore treated as preliminary, unverified context, not repository evidence or representative market research.
- Proposed design scope recorded in the checklist:
  - New proposed data domains: owner account/session, property, room, tenant, tenancy/room assignment, rent charge, manually recorded rent receipt, non-rent income, expense, owner verification, property authorization verification, evidence metadata, and restricted review/audit records.
  - Proposed API domains: account/session; property and room CRUD; tenant/tenancy; rent charge and manual receipt; income/expense; owner summary; and restricted owner/property verification review.
  - Proposed authentication direction: server-managed revocable sessions and authorization derived from authenticated identity. The existing demo owner header is not an authorization model.
  - Proposed verification separation: account authentication, owner identity verification, and property-management authorization are distinct decisions. Unverified properties remain private/draft; no Verified Owner badge is awarded before review and approval.
  - Public listing visibility, document evidence types, secure evidence storage, retention, deletion, review access, and local/legal applicability require further owner decisions and qualified Philippine/local review before collection or implementation.
- Changes made:
  - Updated [Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md) to record this design as proposed and implementation as gated on review/approval.
  - Updated [Boardly_Progress_Log.md](./Boardly_Progress_Log.md) with this planning record.
- Tests and implementation:
  - No application tests were run; this was a design-only task.
  - No application code, database schema, migrations, packages, environment files, secrets, or external services were accessed or changed.
- Pending decisions:
  - Review/approve the proposed data entities, API contract, session model, and owner/property verification boundaries before implementation.
  - Determine the minimum personal data and evidence required, who may review it, public listing eligibility, retention/deletion periods, appeals/re-review, and which Philippine/local legal or permitting requirements apply.
  - Reconcile older docs that state the backend is only planned with the current verified FastAPI demo API; no architecture documents were changed in this planning phase.
- Recommended next action:
  - Obtain owner review and explicit approval for the revised design, resolving data-collection and verification choices before any database, authentication, document handling, or frontend integration work.

## Session 2026-10-23 — Consolidated owner-first MVP design revision (planning only)

- Decisions confirmed by the owner:
  - Prioritize persistent owner property/room workflows, availability, minimal tenant assignment, manual rent tracking with partial receipts, expenses, and accurate dashboard summaries.
  - Support multiple properties per owner and minimize tenant personal data.
  - Use a cash-recording basis and prevent duplicate charges and rent-receipt double-counting.
  - Preserve the approved authentication decisions: email/password, self-service owner registration, no MVP email verification, server-side cookie sessions, seven-day idle timeout, 30-day maximum lifetime, and CSRF protection.
  - Preserve the core table names `users`, `owners`, `properties`, `rooms`, and `sessions`; keep coordinates excluded.
  - Allow unverified owners to manage private properties. Defer evidence collection/uploads, reviewer workflow implementation, and public verification badges until privacy/security/legal decisions are approved.
  - Defer public discovery, maps, messaging, automated payments, subscriptions, and advanced AI; preserve existing useful UI.
- Consolidated design recorded in the checklist:
  - Retains the five named core tables and proposes MVP tables `tenants`, `room_assignments`, `rent_charges`, `rent_receipts`, `income_entries`, `expenses`, and restricted `audit_events`.
  - Defines proposed fields/types, ownership relationships, API routes and payload conventions, owner scoping, error behavior, cash-basis period semantics, shared frontend source-of-truth approach, and acceptance tests for persistence, updates, assignments, partial receipts, financial calculations, session/CSRF rules, and cross-owner isolation.
  - Keeps `owner_verification_cases` and `property_verification_cases` plus evidence/reviewer records as future, gated data domains—not document upload or collection work for the MVP.
  - Lists remaining security implementation review details separately from the already-approved account/session decisions.
  - Records unresolved business decisions: occupancy source of truth, rent charge cadence/period semantics, overpayment handling, tenant record reuse/minimal fields, and financial correction semantics.
- Files changed:
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md) — consolidated proposed design, dependencies, APIs, relationships, ownership, error handling, frontend data flow, and acceptance tests.
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md) — this decision and planning record.
- Tests and implementation:
  - No application tests were run; this was documentation-only planning.
  - No application code, package manifest, database schema/migration, database connection, `.env` file, secret, or external service was accessed or changed.
- Status:
  - Owner-first product direction and authentication/session decisions are confirmed.
  - Revised complete schema/API/business-rule design is proposed and awaits owner review before implementation authorization.
  - No owner verification documents are requested or collected. No upload, badge, reviewer permission, storage, retention, or deletion workflow is implemented.
- Recommended next action:
  - Review the consolidated design and decide the remaining occupancy, charge-period, receipt-overpayment, tenant-reuse, and financial-correction rules. Then explicitly approve the schema/API design and the next implementation phase.

## Session — Final owner-first MVP design decisions incorporated (planning only)

- Owner decisions now settled and recorded in the checklist:
  - Room occupancy is derived from an active assignment. The API returns both stored `availability_status` and effective `status`; clients cannot set `occupied` directly.
  - Rent charges are created manually for a monthly `YYYY-MM` period. Automatic recurring charge generation remains deferred.
  - Partial receipts are supported; overpayment is rejected atomically. Receipt corrections use append-only, reasoned reversals and new corrected receipts.
  - An owner may reuse a tenant record across their own properties. Tenant names are not unique, and records remain private and owner-scoped.
  - Charges and receipts are not edited/deleted to correct mistakes. Charges are voided with reasons and linked replacements; receipts are reversed wholly/partially with cumulative reversals capped at their original amount. Income and expenses are similarly voided and replaced. Audit history is retained.
- Design consistency corrections:
  - A partial unique constraint now allows one non-void charge per assignment/month while preserving voided charge history and allowing a linked corrected charge for the same month.
  - API contracts now include owner-scoped tenant listing/creation for reuse and explicit income/expense void operations.
  - Acceptance tests now cover owner-scoped tenant reuse, derived occupancy, monthly charge replacement, partial/full receipt reversal, concurrent overpayment protection, audit history, and corrected financial totals.
  - Settled business rules were removed from the unresolved-decision list.
- Decisions that were still open at this earlier checkpoint (resolved by the later 2026-10-23 entry below):
  - Whether display name alone is sufficient tenant information for the initial workflow.
  - Whether owners may view financial audit-event details or those details are restricted to privileged administrators.
  - The default due-day convention for manually created monthly charges.
- Files changed:
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md) — reconciled schema constraints, relationships, endpoint descriptions, correction rules, acceptance tests, and remaining decisions.
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md) — recorded the final decisions and design-only status.
- Tests and implementation:
  - No application tests were run; this task only updates design documentation.
  - No application code, migration, package, database connection, `.env` file, secret, or external service was accessed or changed.
- Status and next action:
  - The consolidated owner-first MVP design now incorporates the latest decisions and awaits owner review and explicit approval before implementation.
  - At that checkpoint, the next step was to resolve the three listed product/data decisions. The following entry records that the owner has since resolved them. Security review of implementation safeguards remains required but does not reopen the approved authentication decisions.

## Session 2026-10-23 — Final tenant, audit, and rent due-date design (planning only)

- Owner decisions incorporated:
  - Tenant records use an internal unique ID, required `full_name`, and optional `phone_number`; no username or tenant login in the owner-first MVP.
  - Tenants may be reused across properties of the same owner; names are not unique. Tenant details are restricted to that owner and never appear in public listing payloads or another owner's account.
  - Owners may read audit history for their own property and financial records. Any broader administrative access requires explicitly authorized personnel; there is no general MVP admin dashboard.
  - Every monthly rent charge requires an owner-supplied due date. The rental period is `YYYY-MM`; no due date is inferred from a default day.
- Design updates in the checklist:
  - Specified a `tenants` table with owner FK, `full_name`, optional normalized phone, validation rules, owner-scoped access and privacy safeguards.
  - Specified the monthly `rent_charges.period` as `CHAR(7)` with valid `YYYY-MM` constraints, a required stored `due_date`, and a partial unique constraint for one non-void charge per assignment/period.
  - Defined due-date calculations: outstanding is the unpaid balance on non-void charges as of the reporting date; overdue is the positive unpaid balance only after the supplied due date has passed. Charges due are shown separately from cash receipts.
  - Defined owner-filtered audit access, reasoned append-only financial corrections/reversals, and log minimization excluding tenant names/phone numbers, credentials, tokens, document contents, and unnecessary payloads.
  - Added acceptance tests for required/invalid names, optional and valid/invalid phone numbers, duplicate names, same-owner reuse, cross-owner isolation, public/log privacy, supplied due dates, due-date boundaries, and audit access control.
  - Updated implementation order to match the requested dependency sequence from design/security review through database, auth, core workflows, frontend source-of-truth integration, and end-to-end acceptance testing.
- Repository facts versus proposed design:
  - The existing implementation remains a demo/in-memory property API with separate mock/local owner dashboard and renter state; there is no persistent tenant, rent, expense, audit, or session implementation.
  - All schema, endpoint, validation, privacy, financial, and audit details added here are proposed design decisions, not implemented behavior.
- Files updated:
  - [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md) — consolidated schema, API fields, privacy/access rules, financial due-date logic, acceptance tests, and implementation order.
  - [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md) — recorded this planning revision and current status.
- Tests and implementation:
  - No application tests were run; this was a documentation-only task.
  - No application code, database migration, package, live database connection, `.env` file, secret, or external service was accessed or changed.
- Remaining blockers and next action:
  - No additional product decision blocks finalizing the schema/API design. Explicit owner approval of this consolidated design is still required before implementation.
  - Before real tenant information is collected, approve actual retention/deletion and notice procedures and review the implemented data flow against applicable Philippine privacy requirements, with qualified advice as appropriate.
  - Review implementation security safeguards without reopening the approved authentication decisions. Then begin the approved implementation sequence only after explicit authorization.

## Session 2026-10-24 — Safeguards review and PostgreSQL schema foundation

- Owner authorization:
  - The owner approved the consolidated owner-first MVP design and authorized the implementation phase, beginning with PostgreSQL connectivity, models, and migrations.
- Security safeguards review:
  - A read-only review found the existing demo API derives identity from caller-controlled `X-Owner-Id` and defaults missing identity to `demo-owner` in [Backend/app/main.py](../Backend/app/main.py). This permits unauthenticated owner impersonation against the demo in-memory records and must not be carried into persistent private-record access.
  - Password authentication, server-side session behavior, CSRF protection, production owner authorization, and safe application error logging are not implemented. The `sessions` table is only a schema; it does not establish authentication.
  - Hash configuration/password policy, login throttling and recovery, cookie/proxy assumptions, CSRF mechanism, production CORS origins, and safe application logging remain approval items before authentication or protected API implementation. PostgreSQL row-level security was not added; decide whether it is required before protected database APIs are built.
  - No security fix was applied to the demo owner header because that security change requires separate owner approval. The database models do not connect the existing demo API to PostgreSQL.
- Database implementation:
  - Added SQLAlchemy models for all 13 approved MVP tables: `users`, `owners`, `properties`, `rooms`, `sessions`, `tenants`, `room_assignments`, `rent_charges`, `rent_receipts`, `rent_receipt_reversals`, `income_entries`, `expenses`, and `audit_events`.
  - Added exact `NUMERIC(12,2)` monetary fields, timezone-aware timestamps, owner-consistent composite foreign keys, tenant field constraints, property/room values, sliding seven-day idle and 30-day absolute session lifetime constraints, and partial unique indexes for active room assignments and non-void monthly rent charges.
  - Added SQLAlchemy engine/session-factory configuration that reads `DATABASE_URL` from process environment only. Alembic likewise requires that variable and does not load `.env` files.
  - Added the initial Alembic migration, PostgreSQL and migration dependencies, and a test-only requirements file.
  - No production URL was configured or used; no production database was contacted. The existing Windows PostgreSQL service was not used. Verification used a separately initialized PostgreSQL 18 cluster bound to localhost on a temporary port, with a dedicated test database, then stopped and removed that temporary cluster.
- Tests and checks actually run:
  - From `Backend/`, `.\.venv\Scripts\python.exe -m pytest -q tests\test_database_schema.py` against the dedicated PostgreSQL test database — **9 passed**, including a `SELECT 1` connection check through the application engine factory.
  - From `Backend/`, `.\.venv\Scripts\alembic.exe check` against that database — **PASS**, no model/migration drift.
  - From `Backend/`, `.\.venv\Scripts\alembic.exe downgrade base` followed by `.\.venv\Scripts\alembic.exe upgrade head` against that same disposable test database — **PASS**; current revision `33b8bb2a2161`.
  - From `Backend/`, `.\.venv\Scripts\python.exe -m compileall -q app migrations tests` — **PASS**.
  - `git diff --check` — **PASS** (Git reported a line-ending normalization warning for `docs/Teck_Stack.md`, not a whitespace error).
  - The first schema test run exposed duplicate database constraint names; names were made table-specific. Final fresh-database migration and tests passed.
  - One later autogeneration attempt against a fresh database failed with Alembic's expected "Target database is not up to date" because the initial revision already existed. No schema change was applied; the final verification correctly applied that existing revision, tested it, downgraded it, and reapplied it successfully.
  - No API-level persistence, frontend-to-database flow, authentication, CSRF, cross-owner API authorization, production logging, backup, or recovery tests were run.
  - No frontend files were changed and no `.env` contents or secrets were accessed.
- Files changed:
  - `Backend/Requirements.txt`, `Backend/Requirements-dev.txt`
  - `Backend/app/db/base.py`, `Backend/app/db/models.py`, `Backend/app/db/session.py`
  - `Backend/alembic.ini`, `Backend/migrations/env.py`, `Backend/migrations/script.py.mako`, and the initial migration under `Backend/migrations/versions/`
  - `Backend/tests/test_database_schema.py`
  - `Backend/README.md`, `docs/Architecture.md`, `docs/Teck_Stack.md`, `docs/Development_Roadmap.md`, `docs/Boardly_Implementation_Checklist.md`
- Current status and next recommended phase:
  - The schema foundation is implemented and verified on a disposable PostgreSQL test database. FastAPI property/room endpoints still use in-memory state, and no application code currently creates a database connection.
  - Next, resolve the security implementation approvals, then implement real email/password authentication and server-side sessions deriving owner identity from the authenticated user. Replace the demo owner header only after those protections are approved and test cross-owner access before persisting private records.
  - Decide whether PostgreSQL row-level security is required before protected database APIs. Resolve tenant data notice and retention/deletion decisions before any real tenant information is collected.

## Session 2026-10-24 — HIGH owner-identity issue blocked pending remediation approval

- Concrete authentication remediation defaults — proposal only; no implementation approval implied:
  - Passwords: use a maintained Argon2id implementation (`pwdlib` with its Argon2 extra) and a calibrated Argon2id profile (initial target 64 MiB memory, 3 iterations, parallelism 4, benchmarked on the deployment class). Store only the encoded Argon2id hash. Recommend a server-enforced minimum of 12 characters, a generous maximum (at least 128), breached/common-password rejection where practical, and no mandatory character-class recipe; the current mock UI's 8-character composition rule is not a backend requirement. Password policy and hash cost require owner approval.
  - Sessions: generate 32 random bytes with Python `secrets`, encode URL-safe for the cookie, and store only SHA-256(token) in the existing unique `sessions.token_hash` column; a fast digest is suitable because the source token has 256 bits of randomness. Keep the raw token only in the HttpOnly cookie. Preserve the approved seven-day sliding idle timeout and 30-day absolute lifetime. Rotate on successful login and privilege/security boundary changes; revoke the replaced session, revoke on logout, password change/reset, and account disablement, and provide a revoke-all operation for security recovery. Update last activity on authenticated requests with bounded write frequency. Define a periodic cleanup job for expired/revoked rows; its scheduling and retention are approval items.
  - Cookie: use a host-only `__Host-boardly_session` cookie (`Path=/`, no `Domain`, `HttpOnly`, `Secure`, `SameSite=Lax`) wherever HTTPS is available. Because browsers require `Secure` for the `__Host-` prefix, use a separate development-only cookie name for local plain-HTTP testing, with `Secure=False` only in that explicitly non-production mode. Clear cookies with matching attributes on logout. Lax fits the current first-party web application and blocks most cross-site sends while allowing ordinary navigation. Confirm production frontend/API site topology and HTTPS/proxy trust before fixing production cookie behavior; use `SameSite=None; Secure` only if an approved cross-site deployment makes it necessary.
  - CSRF: use a session-bound synchronizer token, generated from 32 random bytes, returned by an authenticated CSRF/current-session endpoint and held in frontend memory; require it in a dedicated header for every state-changing request, including logout. Compare in constant time and reject missing/invalid tokens. Do not put the CSRF token in a URL. The current session model has no CSRF digest column, so add one through a new additive Alembic revision if this design is approved; preserve the existing initial migration unchanged. Also validate `Origin` against the exact configured frontend origins for unsafe methods.
  - Login abuse controls: start with a database-backed rolling/fixed-window limiter keyed by normalized email and client network address, e.g. 5 failed attempts per account per 15 minutes plus a broader per-address ceiling; use progressive delay and generic responses, avoid permanent account lockout, and do not add Redis for the MVP. Store only a keyed digest of the address in limiter records if persistence is needed. Exact thresholds, address handling, and cleanup/retention need owner approval and tuning to avoid denial-of-service and privacy side effects.
  - CORS: `allow_credentials=True` only with explicit origins, methods, and headers; never wildcard origins. Keep the existing two localhost development origins only in development. Production origins are undecided until deployment domains are selected. Permit only required methods and headers (including `Content-Type`, the CSRF header, and `X-Request-ID` if adopted), and keep CORS separate from authentication/CSRF enforcement.
  - Logging: use structured event logs with request/correlation ID, route template, status, duration, event category, and outcome; include internal user ID only after authentication when operationally needed. Do not log request bodies, passwords, cookies, session/CSRF tokens, authorization headers, tenant data, or database exception text. Return generic auth/server errors and log sanitized error classes internally. Avoid retaining client IP in application logs by default; any abuse-limiter address key should be minimized/pseudonymized. Log fields, sink, access, and retention require owner approval.
- Authentication and API transition proposal:
  - Add registration/login/logout/current-session and CSRF endpoints. Registration accepts only normalized email and password for the MVP, creates `User` and linked `Owner` in one transaction, and does not collect property/contact/document-preview data or require email verification. Login establishes a server-side session; owner ID is obtained by resolving the authenticated session's user-to-owner relationship.
  - Protect every property/room route with a shared authenticated-owner dependency. Remove the `X-Owner-Id` parameter and `demo-owner` fallback from all routes; ignore no identity header as an alternate identity source. Query and mutate records with the session-derived owner ID in every data-access path. Until these protections exist, do not treat the current demo endpoints as safe for private or persistent data.
  - Keep the current seeded dashboard as an explicitly mock-only preview. Separate it from the API-backed `OwnerPropertySetup` flow in `src/app/App.tsx`; after login, mount the property setup against authenticated endpoints. Update `AuthExperience.tsx` to call the auth API and `OwnerPropertySetup.tsx` to use `credentials: 'include'`, session bootstrap, and the CSRF header. Do not send its property/contact/document-preview fields during account registration. The owner must choose whether the mock preview remains available alongside the authenticated experience or login replaces it.
- Isolation and acceptance checks:
  - Reject all protected requests without a valid, unexpired, unrevoked session with `401`, including requests carrying a forged `X-Owner-Id`. Identity must never come from that header or request payload.
  - With two test owners, verify owner A cannot list, read, update, or delete owner B's property/room records, including guessed resource IDs; test both API-level owner filters and the approved owner-consistent database constraints. Verify create operations attach the authenticated owner's ID regardless of supplied IDs.
  - Cover registration validation/duplicate email behavior, password hash and verification, login errors without account enumeration, session expiry/rotation/revocation, CSRF accept/reject, CORS origins, and sanitized errors/logging. Run only against dedicated local test databases; no production data.
- Existing database artifacts: the untracked SQLAlchemy models, initial Alembic revision, and schema tests are existing local work and must be preserved. `users`, `owners`, and `sessions` already support the account/session relationships, token digest, expiry, and revocation fields. Authentication should build on these models. If CSRF digest or limiter persistence is approved, add a forward-only migration revision; do not edit or regenerate the initial migration. Run schema tests and Alembic drift/upgrade checks on a dedicated disposable local PostgreSQL database after implementation approval.
- Approval boundary before coding:
  - Owner approval is required for the password policy/hash profile; session digest/rotation/revocation and cleanup details; cookie and CSRF contracts plus deployment topology; limiter thresholds/storage; CORS production origins; logging fields/sink/retention; and whether mock preview remains beside the authenticated flow. The approved core requirements (email/password, self-service owner registration, no MVP email verification, server-side cookie sessions, seven-day idle/30-day maximum, CSRF, and session-derived owner identity) remain fixed.
  - PostgreSQL row-level security is a separate decision before protected database APIs; application-level owner-scoped access remains mandatory either way.

- Owner direction:
  - Treat caller-controlled `X-Owner-Id` as a HIGH-priority security issue.
  - The approved architecture requires server-side sessions and session-derived owner identity. Do not treat the header as authentication or retain the `demo-owner` fallback.
  - Provide the remediation plan and obtain approval for unresolved security implementation details before changing authentication code. Keep this issue blocked until the complete remediation is implemented and verified.
- Verified current integration points:
  - `Backend/app/main.py` uses `X-Owner-Id` and the `demo-owner` fallback for every demo property/room route; CORS currently allows credentials but uses wildcard methods and headers.
  - `src/features/properties/OwnerPropertySetup.tsx` hardcodes `demo-owner` and sends `X-Owner-Id` on requests.
  - `src/features/auth/AuthExperience.tsx` uses mock-only login/registration. Owner registration also presents property, contact, and local document-preview fields; these are not connected to backend authentication.
  - `src/app/App.tsx` enters an unauthenticated mock owner preview and currently mounts `OwnerPropertySetup` there, so that API-backed component must be separated from the preview before it can be protected without an ambiguous flow.
  - The `sessions` model has token hash, last activity, idle/absolute expiry, and revocation fields, but no session handling, CSRF storage/mechanism, or auth dependency is implemented. No safe application error-logging implementation was found.
- Proposed remediation plan (not approved for implementation):
  1. Add backend registration/login/logout/current-session endpoints. Use a maintained Argon2id password-hashing implementation; verify hashes server-side, never store or return plaintext passwords, and validate the password policy on the backend. The existing UI currently specifies 8+ characters with upper/lowercase, number, and symbol; confirm whether to enforce that policy or change it.
  2. Generate high-entropy session tokens with the OS CSPRNG, return the raw token only in the cookie, store only a one-way token digest in PostgreSQL, enforce the approved sliding seven-day idle and 30-day absolute expiry, rotate sessions at authentication boundaries, and revoke them on logout and account/password security events. Define expired-session cleanup. The digest, rotation, and cleanup details still need approval.
  3. Use an `HttpOnly` host-only cookie, `Secure` in production, and an explicitly approved `SameSite` value. Bind a synchronizer CSRF token to each session and require it in a custom header for state-changing requests. The current session schema has no CSRF-token field, so the approved mechanism may require a schema/migration update. Confirm HTTPS/proxy behavior and development-only cookie settings.
  4. Select bounded login abuse controls and their storage/thresholds; configure exact credentialed CORS origins, methods, and headers per environment; return generic authentication/database errors and log only minimal event metadata, excluding passwords, cookies, session/CSRF tokens, secrets, tenant details, and request bodies.
  5. Remove `X-Owner-Id` and the shared fallback from all property/room routes. Require an authenticated session and derive owner identity from its user-to-owner association. Preserve the owner sample dashboard as clearly unauthenticated mock data, but do not mount its API-backed `OwnerPropertySetup` in that preview. The real property setup flow will require login and cookie/CSRF-aware API requests; unauthenticated requests, including requests with a spoofed owner header, must receive `401`.
  6. Add backend tests for missing authentication, spoofed owner headers, idle/absolute-expired and revoked sessions, password hash/verification behavior, CSRF rejection/acceptance, generic errors, and owner A versus owner B read/write isolation. Run them on a dedicated local test database; do not use production data.
- Likely files affected if separately approved:
  - Backend: `Backend/app/main.py`, `Backend/app/core/config.py`, `Backend/app/db/session.py`, `Backend/app/db/models.py` plus a migration if CSRF/session fields change, new auth service/router/dependency modules, `Backend/Requirements.txt`, and new auth/authorization tests.
  - Frontend: `src/features/auth/AuthExperience.tsx`, `src/features/properties/OwnerPropertySetup.tsx`, and `src/app/App.tsx`; potentially a shared API client for credentials and CSRF handling.
  - Keep owner/property verification documents and uploads out of account registration; those workflows remain deferred and require separate privacy approval.
- Decisions requiring owner approval before authentication changes:
  - Password-hashing library/algorithm parameters and server-enforced password policy.
  - Session token digest approach, rotation/revocation events, and expiry cleanup.
  - Cookie attributes and environment/proxy behavior; CSRF token mechanism, storage/schema, and response/header contract.
  - Login throttling thresholds/storage, exact CORS origins and allowed methods/headers, and application logging fields/sink/retention.
  - Whether the authenticated owner interface should replace or sit alongside the existing mock preview, and how to keep the property setup API inaccessible from the unauthenticated preview. Do not send the preview's property/contact/document fields to authentication endpoints.
  - PostgreSQL row-level security remains a separate decision for protected database-backed APIs; application-level owner-scoped queries and the approved composite foreign keys remain required either way.
- Status:
  - **BLOCKED:** The HIGH vulnerability remains in the demo code and must not be treated as an acceptable identity mechanism. No authentication, CORS, cookie, CSRF, rate-limit, logging, frontend, or database code was changed during this planning update.
  - Documentation only: this progress-log entry records the proposed plan and approval gates. No tests were run for this entry; no `.env` file or secret was accessed, no production database was contacted, and no destructive operation was performed.

## Authentication and owner-isolation implementation — 2026-10-24

- Owner approval: the owner approved the authentication defaults and implementation sequence, then explicitly approved an additive PostgreSQL login-attempt table for shared throttling across backend workers. No other material security/schema decision was introduced.
- Implemented:
  - Added Argon2id password hashing using maintained `pwdlib` support and the library's recommended profile (locally inspected as `m=65536,t=3,p=4`). Passwords require 12–128 characters with no composition rules.
  - Added owner self-registration and login/logout/current-session/CSRF/password-change routes. Registration creates the user and owner transactionally; email verification and unapproved email recovery are not offered.
  - Added opaque 32-byte CSPRNG session tokens; only SHA-256 digests are stored. Session checks enforce seven-day idle and 30-day absolute expiry on protected requests. Logout and password changes revoke sessions; expired/revoked session cleanup is available via `python -m app.maintenance cleanup-security-records`.
  - Added a session-bound synchronizer CSRF token stored only as a digest, exact trusted-Origin checks on state-changing browser routes, and host-only cookie settings. Production uses `__Host-boardly_session`, Secure/HttpOnly/SameSite=Lax/Path=/ with no Domain; explicit local development mode uses a separate cookie name and localhost origins.
  - Added shared PostgreSQL throttling with account and source buckets, atomic PostgreSQL upserts and advisory transaction locks, five failed attempts per normalized account per 15 minutes, a 30-attempt source bucket per 15 minutes, progressive delay capped at 30 seconds, no permanent lockout, and 24-hour record expiry. Successful login clears the account failure bucket. The keyed limiter requires a 32-byte `BOARDLY_RATE_LIMIT_HMAC_KEY`; raw email and source identifiers are not stored in limiter keys.
  - Added JSON operational logs with request ID, route template, status, duration, category, and outcome. Request bodies, credentials, cookies, tokens, tenant contact data, IP addresses, and raw database errors are excluded.
  - Protected property/room endpoints now derive owner identity exclusively from a valid session and include owner predicates in data queries. Removed the demo header and fallback from application identity logic. The authenticated frontend flow uses cookies and in-memory CSRF state; seeded owner/renter previews remain mock-only and separate from protected API calls.
  - Added the CSRF digest column and login limiter table using two additive Alembic revisions. The original initial migration was preserved. Existing approved models remain intact; no tenant/financial APIs or PostgreSQL RLS were added.
- Files changed: `Backend/app/main.py`, `Backend/app/core/config.py`, new `Backend/app/core/{logging_config,rate_limit,security,settings}.py`, `Backend/app/db/{models,session}.py`, new `Backend/app/routers/auth.py`, `Backend/app/maintenance.py`, `Backend/Requirements.txt`, new `Backend/Requirements-dev.txt`, `Backend/alembic.ini`, new migrations `94ac7fe21b06` and `b06f11e860d2`, new `Backend/tests/{conftest,test_auth_api}.py`, `src/app/App.tsx`, `src/features/auth/{AuthExperience.tsx,api.ts}`, `src/features/properties/OwnerPropertySetup.tsx`, `Backend/README.md`, `docs/Architecture.md`, `docs/Boardly_Implementation_Checklist.md`, `docs/Development_Roadmap.md`, and `docs/Teck_Stack.md`.
- Verification performed on the disposable local PostgreSQL database only:
  - `python -m pytest -q -p no:cacheprovider tests` — **24 passed**. Coverage includes registration, valid/invalid login, session expiry/revocation, CSRF reject/accept, spoofed `X-Owner-Id`, cross-owner read/write isolation, account/source throttling, window expiry, concurrent increments, successful-login clearing, exact Origin/CORS behavior, password-change revocation, and cleanup.
  - Alembic `check` reported no model/migration drift; current revision was `b06f11e860d2 (head)`.
  - Downgrade from head to the original revision and re-upgrade to head both succeeded on the disposable database; the auth test suite passed after the round trip.
  - Direct TypeScript project check and Oxlint completed successfully. A Vite production build also returned success earlier in this session; however, Vite may automatically load `.env` files. This was recognized after that command had run. No `.env` contents or values were printed or deliberately read, and no further Vite command was run. Treat that build result as a verification caveat; rerun only after deciding how to disable Vite env-file loading for verification.
  - FastAPI health and OpenAPI smoke checks succeeded. The Python test suite imports and exercises the changed backend routes.
- HIGH finding status: the application code no longer uses caller-provided `X-Owner-Id` or `demo-owner` as identity; the relevant spoofing and cross-owner tests passed. This closes the identified code-level impersonation path in the tested implementation. It is not a production-readiness or complete security certification; production origins, HTTPS/proxy operation, secret provisioning, deployment controls, recovery, and broader review remain outstanding.
- Environment/operations: no `.env` file was intentionally opened, no production database/service was contacted, and no changes were committed or pushed. The disposable local PostgreSQL container used for tests was stopped after verification. No database credentials or secret values are recorded here.
- Remaining blockers/next backend phase: configure and verify production deployment only after hosting/origin/trusted-proxy and recovery decisions; establish approved backups before production data. Continue with the next approved backend phase—tenant and room-assignment workflow design/implementation—only after the owner resolves tenant notice, retention, and deletion requirements; then implement rent records. Do not collect real tenant data before those decisions. Audit-event API and broader authorized-personnel access remain future work.

## Authentication milestone review and tenant lifecycle proposal — 2026-10-24

- Repository review: the working tree is clean. `main` is at `3e8d8b7` (`Authentication test suite and high severity owner impersonation fixed`) and Git reports `origin/main [ahead 2]`. No fetch or remote operation was performed, so this establishes the configured local tracking relationship, not current remote synchronization. Authentication changes are committed locally; no push was performed in this review.
- Migration review: the repository contains `33b8bb2a2161` (approved initial owner-first schema), followed by additive revisions `94ac7fe21b06` (CSRF digest) and `b06f11e860d2` (shared login attempts). The additive revisions chain from the initial revision and do not replace it. The initial migration was not present in the preceding commit, so Git cannot provide an earlier tracked blob for a byte-for-byte comparison; its current file and revision chain were inspected. No database was contacted and migration commands were not run.
- Authentication follow-up found by source review: `get_authenticated_owner` updates `last_activity_at` and `idle_expires_at`, while `get_db` only yields/closes the SQLAlchemy session. Read-only protected routes do not explicitly commit. SQLAlchemy close rolls back an open transaction, so the sliding idle-expiry update may not persist after read-only requests. The seven-day idle guarantee therefore needs a focused fix and test before it is treated as verified. Do not reopen the completed registration, CSRF, or owner-isolation work. Password recovery and production origin/HTTPS/proxy/secret configuration remain release blockers; no production settings were tested here.
- Tenant lifecycle proposal (planning only; awaiting owner review):
  - Before an owner enters tenant details, provide a short, printable tenant privacy notice that explains the required name, optional phone, purpose (identify/manage occupancy and contact the tenant when needed), access by that owner, any Boardly hosting/service-provider access, retention schedule, and how to raise access/correction/deletion concerns. Boardly should provide the notice template and require the owner to confirm it was communicated before first save. Do not label this confirmation as tenant consent or record consent unless an approved lawful-basis analysis calls for consent.
  - Keep every tenant endpoint behind the authenticated owner dependency and constrain every read/write by the session-derived `owner_id`. Return a generic not-found response for another owner's ID. Keep tenant data out of renter/public payloads, ordinary staff/support views, and general logs. No tenant account is created.
  - Do not retain identifiable tenant information indefinitely. Have the owner define and communicate a schedule based on the service purpose, active occupancy, applicable accounting/legal requirements, and claims needs. Review the record when the last assignment ends and related charges/receipts are settled; remove or anonymize information once no applicable purpose or obligation remains. DPA/NPC materials do not supply one universal retention period for this scenario; do not invent a number. Seek qualified Philippine privacy/legal/accounting advice for any statutory retention that may apply.
  - Separate ending an assignment from deleting a tenant. Block tenant deletion while an assignment is active. If no historical records reference the tenant, permit deletion under the approved retention procedure. If assignments or financial history must remain, preserve assignment/financial rows and the stable internal ID, remove the phone, replace the required name with a neutral former-tenant label, and mark the profile as anonymized; do not cascade-delete financial history. Treat retained IDs/links as potentially pseudonymous, not automatically anonymous. Implement this with additive lifecycle metadata (proposed `archived_at` and `anonymized_at`) only after owner approval; preserve the initial migration and add a new Alembic revision.
  - For audit history, record actor, event type, tenant internal ID, timestamp, and minimal changed-field categories only. Do not copy tenant name/phone or form payload into audit reasons. Prefer predefined reason categories for routine tenant lifecycle events. Application logs must omit tenant IDs when unnecessary and always omit names, phone numbers, and request bodies.
  - Decisions requested before implementation: approve the notice responsibility/confirmation approach; select the retention trigger and interval after legal/accounting review; approve the referenced-row behavior and neutral-name anonymization; and approve the two additive tenant lifecycle columns. Exact notice wording, privacy contact, lawful basis, statutory retention, and backup-erasure handling must be settled from Boardly's real operational setup before real data is collected.
- Proposed next implementation scope after approval: `Tenant` and `RoomAssignment` already exist in the SQLAlchemy model and initial migration. Add lifecycle columns through an additive migration only if approved; implement authenticated owner-scoped tenant list/create/read/update/archive/anonymize endpoints and room assignment start/list/end endpoints; add a notice presentation/owner-confirmation UI in the authenticated owner experience; add API helpers and tests. Test required name/optional E.164 phone validation, same-owner reuse across properties, cross-owner read/write denial, active-assignment deletion rejection, assignment end without loss of rent-history links, anonymization, notice gating, and absence of tenant PII in logs/audit/public responses. Use synthetic data only.
- Documentation status: this proposal is not an approved retention policy and no tenant data was collected. No application, schema, migration, dependency, or frontend code was changed in this review. No `.env`/secret was opened and no production database/service was contacted.

## Persist sliding authentication idle expiry — 2026-10-24

- Confirmed the read-only request path did not persist the ORM changes made by `get_authenticated_owner`: `get_db` yields a request-scoped SQLAlchemy session and closes it without committing. Protected property GET handlers are read-only, so their idle-expiry mutation could be rolled back on session close.
- Focused fix: commit the session activity and idle-expiry update after successful session, account, Origin, and CSRF validation in `get_authenticated_owner`. This preserves the seven-day sliding timeout and caps each refresh at the existing 30-day absolute expiry. Authentication and owner identity behavior were not weakened; no identity header fallback was introduced.
- Added tests that call a protected GET and reload the same session through a separate database session, verifying the persisted seven-day extension and the absolute-expiry cap. The existing expired-idle, absolute-expired, and revoked-session rejection test remains in the suite.
- Verification: `python -m pytest -q -p no:cacheprovider tests` from `Backend/`, targeting the disposable localhost PostgreSQL database — **26 passed in 10.36s**. This includes expired and revoked session rejection. No production DB/service was contacted. The disposable PostgreSQL container remains running temporarily for the separate tenant phase and will be stopped after local verification.
- Files changed in this focused security correction: `Backend/app/core/security.py` and `Backend/tests/test_auth_api.py`. The prior documentation-only edits were preserved. No tenant endpoints or schema changes were included in this correction.
- Next phase now authorized: tenant records and room assignments using synthetic data. Proposed additive metadata is limited to tenant notice acknowledgment time, archive time, and anonymization time. No fixed retention period is encoded. Do not collect actual tenant data until Boardly's notice and retention schedule are finalized.

## Tenant and room-assignment APIs — 2026-10-24

- Scope: implemented after, and separately from, the focused session-expiry correction. Used synthetic test records only. No production database/service was contacted; no `.env` or secret was opened.
- Schema: preserved the original approved migration and previous auth revisions. Added revision `d812c7a4e3f1_add_tenant_lifecycle_metadata.py`, chained after `b06f11e860d2`, with nullable `privacy_notice_acknowledged_at`, `archived_at`, and `anonymized_at` timestamps plus a check constraint requiring anonymized profiles to be archived, have no phone, and use the neutral `Former tenant` label. No fixed retention period was added.
- Tenant API: added owner-scoped list/create/read/update/archive/restore/anonymize/delete operations. Create requires `privacy_notice_communicated: true` and stores the owner acknowledgment time; this is explicitly not tenant consent. Names are required, trimmed, limited to 200 characters and reject control characters. Phone is optional and accepts normalized E.164 form. Owner IDs are derived from the session. Duplicate names remain allowed and tenant IDs can be reused within one owner's properties.
- Lifecycle: active assignments block archive, anonymize, and delete. Historical assignments block hard deletion. Anonymization requires the owner to confirm retention review and that identifiers are no longer needed; it clears phone, replaces the name with `Former tenant`, archives the profile, and keeps its internal ID and all assignment/financial links. Archived tenants can be restored unless anonymized. No automatic purge or invented retention timer exists.
- Assignment API: added owner-scoped assignment list, start, transfer, and end endpoints. Start serializes against concurrent operations with room-row locking and the existing active-room partial unique index. Transfer ends the original assignment and creates a new one in a single transaction, preserving rent-history references to the original assignment. Active assignments drive effective room availability (`occupied`); stored availability status is retained and returned separately. Future start/end dates are rejected because the current state model would otherwise misrepresent present occupancy.
- Audit/privacy: tenant and assignment actions create minimal owner-scoped audit events containing actor, action, entity type/ID, and timestamp, without names, phone numbers, or free-text reasons. Tenant audit reads are scoped to the authenticated owner and return only action/time/entity ID. No broader personnel role or staff audit API was introduced. Structured HTTP logs remain free of tenant payloads/PII.
- Frontend: added authenticated tenant and assignment management UI and API helper. The UI warns that only synthetic data may be used until the actual privacy notice and retention schedule are finalized; the owner checkbox confirms communication of the notice and does not assert consent. The seeded dashboard/renter previews remain mock-only.
- Files changed: `Backend/app/core/security.py`, `Backend/app/db/models.py`, `Backend/app/main.py`, new `Backend/app/routers/{tenants,assignments}.py`, new migration `Backend/migrations/versions/d812c7a4e3f1_add_tenant_lifecycle_metadata.py`, `Backend/tests/test_auth_api.py`, new `Backend/tests/test_tenants_assignments_api.py`, new `src/features/tenants/{api.ts,TenantManagement.tsx}`, `src/app/App.tsx`, `Backend/README.md`, `docs/Architecture.md`, `docs/Boardly_Implementation_Checklist.md`, `docs/Development_Roadmap.md`, and this progress log. The earlier uncommitted documentation edits were preserved.
- Verification:
  - From `Backend/`: `python -m pytest -q -p no:cacheprovider tests` — **31 passed in 14.59s** on the disposable localhost PostgreSQL database. Coverage includes persisted idle refresh after protected GET using a separate DB session, the 30-day cap, expired/revoked rejection, tenant validation/notice acknowledgment, same-owner reuse, cross-owner tenant/assignment/audit access, active-assignment restrictions, archive/restore/anonymize behavior, preserved assignment and rent-charge history, transfer, derived room occupancy, CORS preflight for PATCH/DELETE, and PII-free operational logs.
  - From `Backend/`: `python -m alembic check` against that disposable database — **No new upgrade operations detected**.
  - From repository root: `node_modules/.bin/tsc.cmd -b` — exit 0; `node_modules/.bin/oxlint.cmd` — exit 0 with no warnings; `git diff --check` — clean. No Vite build was run.
  - One early tenant-test run failed on string-vs-UUID assertions in the test code; those assertions were corrected and the final complete suite passed. No application behavior failure remained in the final run.
- Remaining requirements: actual privacy notice text/contact, lawful-basis analysis, and the retention schedule (including any accounting/legal/claims needs and backup handling) remain unfinalized. Do not collect real tenant data until those are resolved. Rent/receipt/income/expense APIs remain the next business-data phase; production config, account recovery, deployment, backup/recovery, and broader security review remain release blockers.

## Rent charges and manual receipts API — 2026-10-24

- Scope: implemented owner-scoped rent-charge, manual receipt, and receipt-reversal API workflows using synthetic test records only. Existing uncommitted work was preserved. No production service/database was accessed, and no `.env` file or secret was opened.
- Schema review: `RentCharge`, `RentReceipt`, `RentReceiptReversal`, owner-consistent foreign keys, `NUMERIC(12,2)` amounts, a valid-period check, positive-amount checks, append-only void/reversal records, replacement links, and a partial unique index for one non-void charge per assignment and period already exist in the original approved migration. The initial migration and Alembic history were not modified; no new migration was needed.
- API implementation: added `Backend/app/routers/rent.py` and mounted it in `Backend/app/main.py`. Authenticated session identity supplies the owner and actor IDs; every charge, receipt, assignment and reversal lookup is owner-scoped. Protected writes retain existing CSRF and trusted-Origin checks.
- Charge behavior: create a valid `YYYY-MM` charge with a required calendar due date and decimal-string amount; list by assignment or owner and read balance; reject duplicate non-void periods; derive overdue only when due date is earlier than the requested/current as-of date and the balance is positive. Charge voiding requires a nonblank reason and zero net applied receipts. The next charge for that assignment/month links itself to the latest unlinked voided charge, with the reverse replacement link stored atomically.
- Receipt behavior: record positive, at-most-two-decimal amounts with an explicit received date, authenticated responsible user, and `manual` source. Responses clearly state that entries are owner-recorded and not electronically verified. Charge-row locks serialize receipt creation and reversal changes; receipts exceeding remaining balance and cumulative reversals exceeding a receipt are rejected with conflict responses. Reversals retain separate amounts, reasons, actors, and timestamps; receipt history includes reversal records. Audit events retain owner/actor/entity and correction reason without request-body logging. No endpoint edits or deletes financial entries.
- Tests added: `Backend/tests/test_rent_api.py` covers required/valid dates, duplicate periods, exact balances and due-date boundaries, full/partial payments and reversals, zero/negative/overpayment rejection, void/replacement links, owner isolation and client owner-ID spoofing, concurrent receipt attempts, and persistence observed by a fresh client and independent database session after writes.
- Verification against the disposable localhost PostgreSQL database `boardly_test`:
  - From `Backend/`, `python -m pytest -q -p no:cacheprovider tests/test_rent_api.py` — **4 passed**.
  - From `Backend/`, `python -m pytest -q -p no:cacheprovider tests` — **35 passed in 24.45s**, including rent, auth, tenant, assignment, and schema tests.
  - From `Backend/`, `python -m alembic check` — **No new upgrade operations detected**.
  - The initial approved migration file had no diff. No new schema revision was required.
  - From repository root, `node_modules/.bin/tsc.cmd -b` and `node_modules/.bin/oxlint.cmd` — both exit 0. No frontend source changes were required by this API-only stage.
  - `git diff --check` reported no whitespace errors; Git emitted line-ending warnings for existing files.
- Remaining scope: no rent UI is connected yet, and sample dashboard values remain mock-only. Income entries, expenses, and dashboard summaries are intentionally not implemented in this phase. A fresh TestClient and new SQLAlchemy session verified database persistence, but a separately launched backend process restart was not performed. Production deployment, account recovery, backup/recovery, privacy notice/retention finalization, and broader security review remain open release requirements.

## Session 2026-11-04 — Verification workflow fixes and reviewer decision completion

- Scope: continued the approved verification workflow implementation by fixing the resubmission/reset behavior and making the reviewer UI expose the full set of backend-supported decisions.
- Code updates:
  - [Backend/app/routers/verification.py](../Backend/app/routers/verification.py) now clears stale reviewer notes and resets document review status when an owner submits a new verification package after a rejection or follow-up request.
  - [src/features/verification/VerificationManagement.tsx](../src/features/verification/VerificationManagement.tsx) now shows clearer owner-facing review messages for rejected and needs-more-information states.
  - [src/features/verification/api.ts](../src/features/verification/api.ts) now exposes the `VerificationDecision` type and includes the backend-supported `suspended` decision.
  - [src/features/verification/ReviewerDashboard.tsx](../src/features/verification/ReviewerDashboard.tsx) now includes a Suspend action so the reviewer UI matches the database model and API contract.
  - [Backend/tests/test_verification_api.py](../Backend/tests/test_verification_api.py) now includes regression coverage for the resubmission reset path and the suspended review decision.
- Validation run:
  - `cd D:\PROJECT\BOARDLY\Backend; .\.venv\Scripts\python.exe -m pytest -q tests\test_verification_api.py` — test file executed successfully, though the environment skipped DB-backed tests because the required PostgreSQL test database configuration was not available in this session.
  - `cd D:\PROJECT\BOARDLY; npm run build` — passed, confirming the frontend still compiles with the updated verification workflow.
- Remaining work: the broader verification workflow still depends on actual backend database configuration and production deployment decisions before it can be treated as production-ready.

## Income, expense, and cash-basis dashboard APIs — 2026-10-24

- Scope: continued into the next approved backend phase after completing the rent API stage. Implemented owner-scoped income/expense records, correction history, audit listing, and dashboard calculations using synthetic test data. No frontend financial screens were modified; no production system, `.env`, or secret was accessed.
- Schema review: existing `income_entries`, `expenses`, and `audit_events` models and constraints already provide exact `NUMERIC(12,2)` amounts, owner-consistent foreign keys, actor IDs, void metadata, and predecessor/replacement links. No migration was needed and the original migration remained untouched.
- Implementation: added `Backend/app/core/money.py` for decimal-string validation and `Backend/app/routers/financial.py`, mounted in `Backend/app/main.py`. Owners can list/create income and expenses per property, void entries with a required reason, and explicitly link a corrected entry using `replacement_for_id`. Original records remain intact; voided entries are excluded from ordinary lists and dashboard totals.
- Dashboard: `GET /api/v1/dashboard/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` is owner-scoped and reports period, cash basis, PHP, total/occupied rooms, charges due by supplied due date, net rent receipts less reversals by event date, non-rent income by received date, expenses by paid date, outstanding and overdue balances as of period end, and deterministic net cash result. Monetary outputs are decimal strings. An owner-scoped paginated `GET /api/v1/audit-events` exposes only minimal event details and correction reasons for that owner's events.
- Tests added in `Backend/tests/test_financial_api.py` cover income/expense creation and voided replacements, invalid decimal/category data, owner-scoped reads/writes and audit access, period validation, and cash-basis dashboard calculations including rent receipt reversals, outstanding, overdue, occupancy, and net cash.
- Verification against the same disposable localhost PostgreSQL database:
  - `python -m pytest -q -p no:cacheprovider tests/test_financial_api.py` — **2 passed**.
  - `python -m pytest -q -p no:cacheprovider tests` — **37 passed in 34.33s** in the final run after correcting one test-only missing CSRF header variable.
  - `python -m alembic check` — **No new upgrade operations detected**.
  - `node_modules/.bin/tsc.cmd -b` and `node_modules/.bin/oxlint.cmd` — both exit 0. No frontend source changes were needed in this backend phase.
  - `git diff --check` — exit 0; the original schema migration has no diff. Existing line-ending warnings are informational.
- Remaining scope: financial prototype screens and the sample dashboard are still mock-only and are not connected to these APIs. This backend work does not establish production readiness; production configuration, deployment, account recovery, backup/recovery, privacy policy/retention finalization, and broader security review remain outstanding.

## Authenticated owner financial UI integration — 2026-10-24

- Scope: connected the authenticated owner workspace to existing rent-charge, manual receipt/reversal, income, expense, audit-history, and cash-basis dashboard APIs. Kept the seeded owner dashboard and renter preview separate and mock-only. Existing uncommitted work was preserved; `.obsidian` changes and `BENCHMARKS.md` were not modified. No migrations, backend code, dependencies, secrets, production services, or Git history were changed.
- Frontend: added `src/features/finances/api.ts`, which reuses the shared `authRequest` client for session cookies, credentials, and in-memory CSRF token handling. Added `FinanceManagement.tsx` and its styles, mounted only in `AuthenticatedOwnerWorkspace`. The UI supports explicit-period rent charges and due dates, balance/status display, manual full/partial receipts, receipt history and reversals, voiding/correcting charges and income/expenses with linked replacements, property-scoped income/expense lists, owner audit events, and selected-period summary values returned by the backend.
- Data handling: amounts and backend summary totals remain decimal strings and are displayed as returned; frontend amount validation does not compute authoritative balances or totals. Duplicate submissions are disabled while mutations are pending. Loading, empty, validation, API error/retry, and success states are provided. Protected calls do not supply owner IDs; API failures, including authentication and CSRF errors, are surfaced rather than replaced with seeded financial data. Manual receipts are labeled as not electronically verified.
- Verification against a newly created temporary PostgreSQL 18 container, bound to localhost with ephemeral storage only:
  - From `Backend/`: `python -m pytest -q -p no:cacheprovider tests/test_rent_api.py tests/test_financial_api.py` — **6 passed in 14.74s**. The tests include charge creation/listing, exact balances/due-date behavior, receipts/reversals, overpayment and ownership isolation, income/expense corrections, audit and dashboard summaries. These are API tests, not browser-driven end-to-end UI tests.
  - From `Backend/`, with `BOARDLY_TEST_DATABASE_URL` and `DATABASE_URL` explicitly set to the local `boardly_test` database: `python -m alembic check` — **No new upgrade operations detected**. The temporary container was stopped after verification.
  - From repository root: `node_modules/.bin/tsc.cmd -b` — exit 0; `node_modules/.bin/oxlint.cmd src/app/App.tsx src/features/finances` — exit 0 with no diagnostics.
  - The default system Python did not have pytest installed; reran successfully using the existing `Backend/.venv` without installing packages. No Vite production build or browser-based UI test was run. No claim is made that refresh/backend-restart persistence was verified end-to-end in the UI; backend persistence tests were already present and the relevant API tests passed against the disposable DB.
- Files changed in this UI phase: `src/app/App.tsx`, new `src/features/finances/{api.ts,FinanceManagement.tsx,FinanceManagement.css}`, `docs/Architecture.md`, `docs/Boardly_Implementation_Checklist.md`, and this log.
- Remaining scope: browser-level verification of interactions across create/refresh flows remains pending. Production configuration, deployment, recovery, backup/recovery, privacy notice and retention finalization, and broader security review remain release requirements. Seeded preview screens intentionally remain nonpersistent and separate from the authenticated workspace.

## Authenticated owner workspace end-to-end verification — 2026-10-24

- Scope: verified available frontend build/type/lint checks and the complete existing backend test suite. Preserved all working-tree changes, including `.obsidian` and `AGENTS.md`; no application, backend, migration, dependency, authentication, or Git history changes were made in this verification pass. No `.env` file, secret value, production database, or external service was accessed.
- Build safety review: `vite.config.ts` uses only the React plugin and does not define custom `define` values or an expanded `envPrefix`. Vite's default `VITE_*` prefix means values with that prefix would be embedded in the client output. To avoid reading any project `.env*` files or inheriting `VITE_*` variables, the production build used Vite's programmatic API with the inspected React plugin configuration, an empty temporary `envDir`, and a temporary output directory; the existing `dist/` was not overwritten. The compiled API base therefore uses the frontend's localhost development default. The output had a 520.71 kB main JavaScript chunk warning.
- Frontend checks:
  - `node_modules/.bin/tsc.cmd -b` — **passed, exit 0**.
  - `npm.cmd run lint` — **passed, exit 0**.
  - First safe CLI build attempt, `npm.cmd run build -- --envDir <empty-temp-dir> --outDir <temp-dist>`, passed the script's TypeScript stage but then failed because this installed Vite CLI does not recognize `--envDir`; the production bundle was subsequently built successfully through Vite's programmatic API.
  - Safe Vite programmatic production build with `configFile: false`, `plugins: [react()]`, `envDir: <empty-temp-dir>`, and `build.outDir: <temp-dist>` — **passed**; 71 modules transformed. The production bundle size warning remains.
- Backend checks against an isolated temporary PostgreSQL 18 container bound to localhost, using only synthetic test fixtures and ephemeral storage:
  - From `Backend/`: `.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests` — **37 passed in 24.72s**. Coverage includes owner registration/login and invalid credentials, sessions/idle and revoked-session handling, CSRF/logout, property/room and tenant/assignment authorization, financial APIs, audit/dashboard summaries, and cross-owner isolation. These tests exercise backend APIs, not frontend browser journeys.
  - `python -m alembic check` with `BOARDLY_TEST_DATABASE_URL` and `DATABASE_URL` explicitly set to the disposable `boardly_test` instance — **No new upgrade operations detected**.
  - The temporary database container was stopped after the checks.
- Browser verification gap: no Playwright/Cypress package or browser test configuration is declared, `npm.cmd ls --depth=0 @playwright/test playwright puppeteer` showed none installed, no local Chrome/Edge/Firefox executable was found, and no browser-control tool is available in this environment. Therefore owner registration/login through React, property/room creation, tenant assignment, charge/receipt/income/expense UI interactions, dashboard/audit rendering, refresh persistence, and true backend-process-restart persistence were **not verified end to end**. Backend API tests and DB persistence fixtures do not establish those browser-level claims. No package was installed.
- API error handling inspection: financial UI requests share the existing session-cookie/CSRF API client; API failures are displayed and there is no fallback to seeded finance records. The separate seeded preview remains distinct from the authenticated owner workspace.
- Files updated for this verification: `docs/Boardly_Implementation_Checklist.md` and this log. No production readiness claim is made.
- Recommended next step: with owner approval, add the smallest browser test setup using Playwright plus a Chromium browser, then implement a synthetic-data owner journey against the disposable PostgreSQL instance and verify page-refresh and backend-restart persistence. Keep production deployment blocked until that journey and the remaining operational/privacy/security prerequisites are reviewed.

## Authenticated owner workspace browser verification — 2026-10-24 (rent-charge blocker superseded below)

- Scope: added only the approved browser-test tooling and its safe local harness, ran the authenticated owner journey, frontend checks, backend suite, and Alembic checks. Preserved the pre-existing uncommitted changes. No application feature source, backend API, database model, migration history, secret, `.env` file, production service, or Git history was changed.
- Browser tooling: pinned `@playwright/test` 1.64.1 and installed its Chromium browser. Added the `test:e2e` script and `playwright.config.ts`. The browser harness starts Vite with `configFile: false`, an empty temporary `envDir`, and only the explicit local API base URL; the build script now uses the same safe environment approach. Tracing and screenshots are disabled so cookies, CSRF tokens, and request payloads are not retained.
- Database isolation: used a fresh PostgreSQL 18 container named `boardly-owner-e2e-db`, with data on tmpfs and port 55435 bound only to `127.0.0.1`. The backend test runner refused URLs outside the explicit local allowlist and queried `current_database()` and `inet_server_port()` before running Alembic upgrade. The test suite used synthetic owner and tenant information only. Stopping the container discarded its temporary records. No production or external service was used.
- Browser result: `npm.cmd run test:e2e -- --reporter=list` — **1 passed (31.9s; command exited 0 after 34.3s)**. It exercised owner registration, invalid credentials, successful login/logout, property and room creation, synthetic tenant creation and room assignment, CSRF rejection and acceptance, partial manual receipt, income, expense, dashboard totals, audit history, API outage/error/retry, refresh persistence, backend stop/start persistence with the same PostgreSQL instance, a second owner's cross-owner read/write denial while explicitly spoofing the first synthetic owner's actual ID in `X-Owner-Id`, and expired-session rejection. At the selected period the browser displayed backend totals of rent due 8000.00, net rent received 3000.00, other income 1200.00, expenses 500.00, and net cash result 3700.00. The session-expiry test changed only the exact synthetic session's idle expiry after verifying the disposable DB identity.
- Verified UI blocker: the authenticated rent-charge form currently serializes its form-only `assignment_id` into the JSON body. The backend requires that identifier in the URL and returned HTTP 422 `extra_forbidden` for `body.assignment_id`. The test asserts this failure. To continue independent receipt, income/expense, dashboard, audit, and persistence checks, it then created a correctly shaped synthetic charge using the same owner's authenticated cookie session and CSRF token through the API. Therefore the test is a successful verification run with a captured defect; **the complete owner workflow is not yet end-to-end verified**. Property/room update controls are also absent from the API-backed screen, so updates were not browser-tested. No test screenshot or trace was saved.
- Frontend checks:
  - `npm.cmd run build` — **passed** (TypeScript project build plus safe Vite production build); 71 modules transformed. Vite reported the existing 520.71 kB main JavaScript chunk advisory.
  - `npm.cmd run lint` — **passed, exit 0, no diagnostics** after removing one unused helper from the new test.
- Backend/database checks on a separate fresh tmpfs PostgreSQL 18 container:
  - From `Backend/`: `$env:BOARDLY_TEST_DATABASE_URL='postgresql+psycopg://boardly@127.0.0.1:55435/boardly_test'; .\.venv\Scripts\python.exe -m pytest -q` — **37 passed in 16.25s**. Pytest emitted one non-failing cache warning because its existing cache path could not be created (`WinError 183`).
  - With `DATABASE_URL` set to the same allowlisted disposable DB, `.\.venv\Scripts\python.exe -m alembic check` — **No new upgrade operations detected**; `alembic current` — `d812c7a4e3f1 (head)`.
  - The E2E runner performed `alembic upgrade head` only after verifying the disposable target. The original migration was not modified. The backend test database container was stopped after checks.
- Files added or updated for this verification: `package.json`, `package-lock.json`, `playwright.config.ts`, `tests/e2e/owner-workflow.spec.ts`, `scripts/safe-vite-build.mjs`, `Backend/scripts/e2e_server.py`, `Backend/scripts/e2e_expire_session.py`, `Backend/scripts/e2e_owner_id.py`, `docs/Boardly_Implementation_Checklist.md`, and this log. No existing uncommitted `.obsidian`, `AGENTS.md`, `src/app/App.tsx`, finance feature, or architecture work was discarded or overwritten. No commit or push was made.
- Remaining blockers: fix and retest the rent-charge form payload; add or explicitly defer property/room editing; test receipt reversals and loading behavior in the browser where required; finalize production origins/proxy/HTTPS configuration, account recovery, privacy notice and retention schedule, backup/restoration, monitoring, dependency/security review, and deployment controls. The separate seeded preview remains nonpersistent and is not used as a fallback for authenticated finance data. Boardly is not production-ready.
- Next recommended task: make the focused rent-charge UI request-payload correction, then rerun the Playwright workflow without direct API setup before proceeding to production-readiness verification.

## Rent-charge UI integration correction — 2026-10-24

- Scope: fixed the authenticated owner rent-charge form to place `assignment_id` only in the route URL and submit only `period`, `due_date`, and `amount` in the JSON body. No backend contract, validation, authentication, CSRF, ownership authorization, database model, or migration was changed.
- Browser test: removed the previous direct-API charge setup. Playwright now creates the charge by filling and submitting the actual owner UI form; it asserts HTTP 201 and the exact request JSON, then sees the charge balance. A duplicate same-period submission through the UI returns HTTP 409 and displays the backend's specific conflict message as an alert. It then records a 3000.00 partial manual receipt against an 8000.00 charge and sees the 5000.00 balance. Backend dashboard responses displayed rent due 8000.00, net rent received 3000.00, other income 1200.00, expenses 500.00, and net cash result 3700.00. No mock financial fallback appeared when the test deliberately aborted a financial API request; the UI showed an error and retry worked.
- Full supported browser journey: `npm.cmd run test:e2e -- --reporter=list` — **1 passed (35.6s)** on the final test version. It exercised synthetic owner registration/login/logout and invalid login, property/room creation, tenant/assignment creation, rent-charge creation and duplicate rejection, partial receipt, income/expense, dashboard/audit, CSRF rejection/acceptance, API error/retry, refresh and same-database backend restart persistence, session expiry, and cross-owner read/write denial despite a spoofed `X-Owner-Id`. No direct API request was used to create a charge. Cross-owner probes and test-only session/database helpers remain test instrumentation rather than UI workarounds.
- Database isolation: used the approved PostgreSQL 18 container bound to `127.0.0.1:55435`, database `boardly_test`, with its data directory on tmpfs. The E2E server verified its database name and server port before migration. All tenant/owner records were synthetic. The test container was stopped after verification, discarding its temporary data. No `.env` file, secret, production database, or external service was accessed.
- Checks: `npm.cmd run build` — **passed** (TypeScript and safe Vite production build; 71 modules, 520.76 kB main JavaScript chunk advisory). `npm.cmd run lint` — **passed, exit 0**. From `Backend/`, `BOARDLY_TEST_DATABASE_URL` explicitly set to the same local disposable database and `python -m pytest -q` — **37 passed in 17.14s**, with one non-failing pre-existing pytest cache warning (`WinError 183`). With `DATABASE_URL` set to that disposable database, `python -m alembic check` — **No new upgrade operations detected**.
- Test refinement: an initial rerun verified the duplicate request was rejected with 409 but failed because the assertion expected a generic status message. Inspection showed the UI correctly rendered the backend's specific “already exists for this rental period” message; the browser assertion now checks that honest visible conflict. The final clean-database Playwright run passed with that assertion and the exact request-body check.
- Remaining UI gap: authenticated property and room editing controls are not present, so update workflows remain unverified. Receipt reversals have backend coverage but were not exercised in this browser journey. This fix closes the rent-charge creation integration defect; it does not establish production readiness.
- Files changed for this correction: `src/features/finances/FinanceManagement.tsx`, `tests/e2e/owner-workflow.spec.ts`, `docs/Boardly_Implementation_Checklist.md`, and this log. Existing uncommitted user changes were preserved; no commit, push, reset, or discard was performed.
- Next integration task: implement and browser-test property/room update controls through the existing authenticated APIs, after review of their current UI/API contracts.
## Authenticated property and room editing — 2026-10-24

- Inspection found that `Backend/app/main.py` had owner-scoped property/room GET and POST endpoints but no update endpoints. The persistent Property model contains name, address, description, and status; Room contains name, type, monthly rent, and availability. Neither model has amenity fields. The older prototype amenity editors use local demo state and were left unchanged.
- Added `PATCH /api/v1/properties/{property_id}` and `PATCH /api/v1/rooms/{room_id}`. Both derive owner identity from the authenticated session, use the existing write/CSRF dependency, reject unknown fields, validate updates, and return 404 for non-owned records. Successful changes create owner-scoped audit events. Room updates lock the room row and reject marking a room available while it has an active assignment; occupancy in responses remains derived from active assignments. No database model, migration, dependency, or schema change was made.
- Added authenticated UI forms for editing all existing persistent property fields and room name, type, rent, and availability. Updated records come from the API response; a shared owner-data-changed event refreshes property/room and dashboard data after edits and assignment actions. Active rooms display assignment-derived occupancy and do not offer a manual availability control. The shared API client now extracts safe Pydantic validation messages from FastAPI error arrays.
- Browser result: `npm.cmd run test:e2e -- --reporter=list` — **1 passed (32.7s)** on the final test version against PostgreSQL 18 `boardly_test` in a tmpfs container bound to localhost. Using synthetic records, Playwright created a property and room, observed a useful property validation error, updated property name/city, started an assignment, observed a useful invalid-rent error, updated room name/type/rent, and confirmed active occupancy remained displayed. Both edits remained visible after browser refresh and backend stop/start with the same test database. A second owner’s property and room PATCH attempts returned 404 even while supplying the other owner’s ID in `X-Owner-Id`. The same journey also rechecked property/room creation, rent charge, partial receipt, dashboard totals, CSRF rejection/acceptance, financial error/retry, logout, expiry, and cross-owner isolation.
- Backend tests: `BOARDLY_TEST_DATABASE_URL` explicitly targeted the same disposable localhost `boardly_test` database. Focused property/assignment suite: **6 passed in 5.87s**. Full `python -m pytest -q -p no:cacheprovider`: **38 passed in 18.00s**.
- Frontend checks: `npm.cmd run build` — **passed**, TypeScript and Vite production bundle built; main JS chunk is 526.95 kB and has the existing size advisory. `npm.cmd run lint` — **passed, exit 0**.
- Migration check: `DATABASE_URL` explicitly targeted the disposable test database; `python -m alembic check` — **No new upgrade operations detected**. Existing migrations were not modified and none were added.
- Verification iterations found and corrected two UI synchronization/test issues before the final pass: property cards needed a refresh after assignments to show derived occupancy, and an update status was rendered twice. The final Playwright run passed after both corrections. The database container was stopped after testing, discarding its tmpfs data. No `.env` file, secret, production service, or real tenant information was accessed. No Git history changes were made.
- Remaining gap: amenity editing in the prototype is not persistent and is not presented as saved in the authenticated owner property/room editor. Adding persistent amenities needs an approved field/data contract and a new additive migration before implementing API/UI support. Boardly is not production-ready.
- Files changed: `Backend/app/main.py`, `Backend/tests/test_tenants_assignments_api.py`, `src/features/properties/OwnerPropertySetup.tsx`, `src/features/tenants/TenantManagement.tsx`, `src/features/finances/FinanceManagement.tsx`, `src/features/auth/api.ts`, `tests/e2e/owner-workflow.spec.ts`, `docs/Boardly_Implementation_Checklist.md`, and this log.
- Next recommended task: decide the persistent amenity data contract (property-level and/or room-level fields and allowed values), then seek approval for the additive schema migration and implement its owner-scoped API/UI support.
## Persistent property and room amenity storage — design proposed, awaiting approval — 2026-10-24

- Inspection: the current demo UI supports eight property amenities (CCTV, Free Wi-Fi, Laundry area, Kitchen access, Parking, Study area, 24/7 water, Generator) and six room amenities (Free Wi-Fi, Air conditioning, Private bathroom, Study desk, Wardrobe, Window). Property and room controls are separate, and renter demo filters match an amenity listed at either scope. These values currently live in seeded/local `DashboardData`; the persistent `Property` and `Room` models and authenticated APIs have no amenity data.
- Recommendation: persist both scopes in separate normalized `property_amenities` and `room_amenities` association tables, with one row per parent and stable amenity key. The tables should carry `owner_id`, use composite owner-scoped foreign keys to the existing property/room `(id, owner_id)` keys, and enforce uniqueness for `(property_id, amenity_key)` or `(room_id, amenity_key)`. This keeps owner boundaries verifiable in the database, prevents duplicates under concurrent requests, and supports later filtering without a polymorphic parent reference.
- Proposed keys: property `cctv`, `wifi`, `laundry_area`, `kitchen_access`, `parking`, `study_area`, `water_24_7`, `generator`; room `wifi`, `air_conditioning`, `private_bathroom`, `study_desk`, `wardrobe`, `window`. Keep user-facing labels in the frontend. Custom amenity text is outside the current checkbox UI and is not proposed for the MVP.
- Proposed API contract: include `amenities: string[]` in property and room GET representations. Add optional `amenities` arrays to existing property/room create and PATCH request models. Omitted PATCH field leaves the saved set unchanged; an explicit empty list clears it; a nonempty list replaces the full set. Reject duplicate keys and unknown or wrong-scope keys with 422. Existing GET property and room-list responses provide the data; no standalone amenity endpoints are needed for this replace-all workflow.
- Proposed additive Alembic revision: create the two association tables with allow-list check constraints, composite owner-scoped foreign keys, cascading association cleanup on parent deletion, and per-parent composite primary keys. Set its `down_revision` to current head `d812c7a4e3f1`. Preserve the initial revision and all existing migration files. No backfill from mock data is planned; current persistent records should read as empty amenity lists. No migration has been created.
- Security and UI: reuse authenticated owner dependencies and CSRF for writes, scope each parent lookup to the session owner, reject owner IDs in request bodies, and include changes in the existing property/room audit action. In the authenticated property/room editor, populate checkbox state from the API, save through existing APIs, disable submission while saving, and report loading, validation, success, and API errors distinctly. Keep seeded preview amenity controls visibly separate and never present their local state as persisted.
- Acceptance tests proposed: create property/room records with amenity keys; retrieve exact lists from GET after refresh and backend restart; replace sets and clear with `[]`; ensure omitted PATCH preserves values; reject duplicates, unsupported/wrong-scope keys, null, and malformed input; verify the database uniqueness constraint; reject missing/invalid CSRF; and verify another owner cannot update a room's amenities (404 and unchanged data), including when sending a spoofed `X-Owner-Id`. UI tests should verify labels, loading/error/success states, retry behavior, and that failed writes do not change displayed saved amenities.
- Status at design time: design only, pending owner review. This historical entry records the proposal before implementation; it is superseded by the later amenity implementation in the current repository. No application code, models, migrations, dependencies, database, or Git history were changed during the design-only step.

## MVP and production-readiness audit — 2026-10-24

- Repository state was inspected before this audit: working tree clean at commit `3b59fe5` (`property and room amenity design done`). No `.env` file, secret, production service, or real personal data was accessed.
- Ongoing amenity browser test: **PASS**. After explicit Docker permission approval, the existing Playwright journey ran against the disposable container on `127.0.0.1:55435`; it passed property/room amenity create/replace/clear, CSRF rejection, refresh, backend restart persistence, and cross-owner assertions through the actual browser UI.
- Receipt reversal browser coverage: the first updated run **FAILED** on a stale assertion expecting the pre-reversal 5000.00 balance. The assertion was corrected without weakening the workflow. The final rerun **PASS** (`npm.cmd run test:e2e -- --reporter=list` — 1 passed in 37.3s): partial reversal, visible 409 over-reversal handling, full reversal, applied/reversed amounts, restored 8000.00 balance, updated net rent received 0.00, net cash result 700.00, refresh, backend restart persistence, and isolation all passed.
- Goal 1 result: **PASS** for the supported authenticated owner MVP workflow. The final synthetic-data browser run covers authentication, property/room/amenities, tenant assignment, charge creation and duplicate rejection, partial receipt, partial/full reversals, income/expense, dashboard/audit, CSRF, API error/retry, refresh/restart persistence, session expiry, and cross-owner isolation.
- Goal 2 results: password recovery is **FAILED** because the source explicitly says it is unavailable and no reset/email flow exists. Dependency review is **FAILED** for this audit because `npm.cmd audit --json` could not reach the npm advisory endpoint due to a local TLS certificate error; no vulnerability result was inferred, and no Python dependency audit was run. Production configuration, HTTPS/trusted proxy/CORS, persistent production PostgreSQL, deployment verification, and tenant privacy operations are **PENDING**. Backup/restore and monitoring/alerting are **FAILED** because no tested operational procedure or alerting system was found. Overall production readiness is **FAILED**.
- Verified supporting evidence remains: prior recorded frontend build/lint passed; prior recorded backend suite passed on disposable PostgreSQL; prior recorded Alembic drift checks were clean. Those results do not establish production readiness.
- Documentation action completed: the implementation checklist now records separate MVP and production statuses, evidence, and remaining gaps. No application code, migration, dependency, security setting, production configuration, or data was changed during this audit.
- Verification task completed. Next recommended task: diagnose the npm registry TLS trust issue using the environment's approved CA configuration (for example, Node's system-CA option or the organization's trusted CA), then rerun `npm.cmd audit --json`; do not disable TLS verification or infer dependency safety from the failed audit.

## npm audit TLS diagnosis — 2026-10-24

- Confirmed repository state before investigation: existing browser-test changes and documentation changes were preserved; no application code, package manifest, lockfile, `.env` file, secret, certificate, global configuration, or production service was changed.
- Confirmed npm configuration (values inspected without reading config-file contents): project and user registry are `https://registry.npmjs.org/`; `strict-ssl` is `true`; project/user `cafile` and `ca` are unset. No project `.npmrc` file was found. The user/global npm config paths were identified but not opened, so credentials were not exposed.
- Confirmed default trust failure: a Node HTTPS request to the npm registry returned `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. This is consistent with a missing issuer chain in Node's default CA set, commonly caused by a corporate/network TLS-interception certificate or an incomplete local certificate chain. The corporate/network cause is a **hypothesis**, not confirmed from certificate inspection.
- Confirmed system-store comparison: the same HTTPS request with temporary process-only `node --use-system-ca` returned HTTP 200. This establishes that the Windows/system CA path can validate the registry chain in this environment; it does not by itself identify which certificate authority supplied the chain.
- Confirmed audit result using only the temporary system-CA diagnostic: `npm.cmd audit --json` returned advisory JSON for the lockfile and reported 2 findings total: 1 low (`@vitejs/plugin-react` via Vite) and 1 high affecting installed `vite@8.3.2`, with no automatic fix available in the report. The audit command's connectivity problem is therefore diagnosed, but the dependency review is **FAILED**, not safe/clean. Python dependencies were not audited.
- Safe smallest fix recommendation: obtain the approved corporate/network CA chain from the network or IT owner, then configure the trusted CA for the audit environment only—prefer a documented process/CI setting such as Node's system-CA support if approved, or an approved npm `cafile` path containing the CA chain. Do not set `strict-ssl=false`, use an insecure registry, ignore certificate errors, or install certificates globally without review.
- Approval gate: no CA, npm, Node, or global configuration change was applied. Wait for owner approval and the authoritative CA/configuration choice before changing any environment or rerunning the audit as a standard command.

## npm audit verified findings — 2026-10-24

- Approved diagnostic command: `NODE_OPTIONS=--use-system-ca npm.cmd audit --json`. No global npm setting, project configuration, package manifest, lockfile, or dependency was changed. The command completed with exit code **1** because vulnerabilities were reported.
- Audit metadata: 78 total dependencies (7 production, 72 development, 46 optional); 2 vulnerable package entries total: 1 low, 1 high, 0 critical. The affected packages are development dependencies, not production runtime dependencies, but they still affect the local/build tooling risk surface.
- Direct package/path findings:
  - `boardly > vite@8.3.2` — direct dev dependency; package severity **high**. `fixAvailable: false` in the audit report. The report lists these advisory references and affected range `>=8.3.0 <=8.3.2`: `GHSA-698v-4r3x-3vcv` (moderate, CWE-78; launch-editor omits `%` escaping on Windows), `GHSA-r825-w8mm-5pxw` (moderate, CWE-88; editor CLI flag misinterpretation), `GHSA-587h-7wmj-h5pm` (high, CWE-77; Windows `fs.existsSync()` bypass), `GHSA-9jrq-w75r-8gcw` (low, CWE-80; cross-origin script execution through Vite custom middleware), `GHSA-rq7h-c2jc-7f22` (moderate, CWE-22/CWE-284; files outside `server.fs.allow` on non-Windows), and `GHSA-vfpm-58rq-9qcg` (moderate, CWE-22/CWE-200/CWE-209; first four bytes exposure through `?vite-wasm-instance`).
  - `boardly > @vitejs/plugin-react@6.1.1 > vite@8.3.2` — direct dev dependency with the vulnerable Vite dependency path deduped to the same installed `vite@8.3.2`; package entry severity **low**, via `vite`. Its audit entry also reports `fixAvailable: false`; no separate plugin-specific advisory was listed.
- Patched-version status: the audit report provides **no recommended patched version** and marks automatic remediation unavailable. A read-only direct registry query reported current candidate tags `vite@8.3.5` and `@vitejs/plugin-react@6.1.2`; Vite 8.3.5 is outside the audit's affected `<=8.3.2` range and is semver-compatible with the manifest's `^8.3.0`, but this is only a candidate until the owner approves updating the lockfile and a subsequent audit verifies it. The npm `view` command itself hit an npm-cache `EPERM`, so the direct HTTPS registry query was used only to inspect metadata.
- Unresolved findings: all 2 audit package findings remain unresolved; no package was upgraded, no `npm audit fix` was run, and no lockfile was changed. Dependencies must not be described as secure.
- Smallest remediation plan for approval: update only the direct development tooling needed (`vite` to an audited version outside the affected range, and update `@vitejs/plugin-react` only if compatibility/re-audit requires it), run the existing build/lint/E2E checks, rerun the audit with approved system-CA support, and review the resulting lockfile diff. Do not apply this plan until separately approved.

## Approved frontend-tool remediation attempt — 2026-10-24

- Current versions inspected before changes: `vite@8.3.2` and `@vitejs/plugin-react@6.1.1`, both direct development dependencies. Node 24.19.0 satisfies their declared engine requirement; plugin React's Vite peer range `^8.0.0` is compatible with the approved target `vite@8.3.5`.
- Registry metadata was inspected read-only: candidate tags were `vite@8.3.5` and `@vitejs/plugin-react@6.1.2`. No package was installed and no package or lockfile entry was changed.
- The approved non-mutating resolver command, using default TLS as required for installation (`npm.cmd install --save-dev vite@8.3.5 @vitejs/plugin-react@6.1.2 --package-lock-only --dry-run --ignore-scripts`), produced no resolution result and remained blocked on the known default Node certificate-chain problem. It was interrupted after waiting; no mutation occurred.
- Constraint result: using `NODE_OPTIONS=--use-system-ca` for package installation would exceed the approval, and manually constructing lockfile entries would bypass npm's resolver. Therefore the targeted update is **BLOCKED**, not applied.
- Post-update build, TypeScript, lint, Playwright, and backend tests were **NOT RUN** because no dependency update occurred; prior results remain historical and are not post-remediation evidence.
- Current unresolved status: audit findings remain against `vite@8.3.2`/`@vitejs/plugin-react@6.1.1`; dependencies are not confirmed secure. Next required approval decision is whether to permit the same temporary system-CA process setting for the package-resolution/install command, or provide an approved CA configuration that preserves TLS verification for npm installation.

## Targeted frontend-tool update and verification — 2026-10-24

- Approval used: temporary Node system-CA support for the package resolution/install command only. `strict-ssl=true` remained enabled; no global npm/Node configuration was changed, and the temporary environment variables and disposable npm cache were removed after each command.
- Compatibility: `vite@8.3.5` and `@vitejs/plugin-react@6.1.2` satisfy the existing Node 24.19.0 engine requirement; plugin React accepts Vite `^8.0.0`. No framework or package-manager change was made.
- Dependency update: `package.json` now requests `vite@^8.3.5` and `@vitejs/plugin-react@^6.1.2`; installed and lockfile-resolved versions are exactly `vite@8.3.5` and `@vitejs/plugin-react@6.1.2`. npm refreshed only the dependency-graph entries required by these versions, including Rolldown/OXC/PostCSS-related entries. No unrelated top-level dependency was upgraded, and `npm audit fix --force` was not used.
- Audit: temporary-system-CA `npm.cmd audit --json` exited **0**. Reported 78 dependencies total (7 production, 72 development, 46 optional) and **0 info, 0 low, 0 moderate, 0 high, 0 critical; total 0**. The previously reported Vite findings are no longer reported. This is a clean npm audit result, not a blanket claim that every dependency or production security risk is safe; Python dependencies were not audited.
- Verification results:
  - `npm.cmd run build` — **PASS**; TypeScript build and Vite 8.3.5 production build completed, 71 modules transformed. Existing large-chunk advisory remains (529.08 kB main JS output).
  - `npm.cmd exec -- tsc -b --pretty false` — **PASS**.
  - `npm.cmd run lint` — **PASS**.
  - `npm.cmd run test:e2e -- --reporter=list` with explicit disposable `postgresql+psycopg://boardly@127.0.0.1:55435/boardly_test` — **PASS**, 1 passed in 51.1s. Existing owner workflow passed amenities, receipt reversals, persistence, CSRF, and owner isolation after the update.
  - From `Backend/`, full `d:/PROJECT/BOARDLY/Backend/.venv/Scripts/python.exe -m pytest -q -p no:cacheprovider` with the same explicit disposable database — **PASS**, 50 passed in 25.77s.
  - From `Backend/`, `DATABASE_URL` set to the same explicit disposable database, `d:/PROJECT/BOARDLY/Backend/.venv/Scripts/python.exe -m alembic check` — **PASS**, no new upgrade operations detected.
- No production service, `.env` file, secret, or real personal data was accessed. No commit, push, reset, discard, or unrelated package change was performed.
- Remaining review item: Python dependency auditing and broader production-readiness checks remain separate from this npm remediation. Do not represent the entire dependency set or Boardly as production-ready solely from this clean npm audit.

## Python dependency security audit — 2026-10-24

- Repository inspection found the actual Python manifests `Backend/Requirements.txt` and `Backend/Requirements-dev.txt`. `Requirements-dev.txt` includes the application requirements with `pytest` and `httpx2`; no Python lockfile, `pyproject.toml`, `Pipfile`, or other Python dependency manifest was found.
- The Boardly backend environment is `Backend/.venv`, Python **3.14.7**, pip **26.2.1**. Installed package versions were inspected without accessing `.env` files or secrets; the environment includes FastAPI 0.143.5, Uvicorn 0.54.0, SQLAlchemy 2.1.6, Alembic 1.20.1, psycopg 3.3.6, pwdlib 0.3.1, pytest 8.4.2, and their installed transitive packages.
- Audit-tool availability: neither `pip-audit` nor `safety` is installed in the environment or available as a command. No Python vulnerability audit completed, so Python dependencies are **not declared secure**.
- Non-security check: `d:/PROJECT/BOARDLY/Backend/.venv/Scripts/python.exe -m pip check` — **PASS**, `No broken requirements found.` This confirms dependency metadata consistency only and does not detect known vulnerabilities.
- Smallest safe next step requiring approval: create a disposable audit-only virtual environment outside the repository, install a trusted audit tool such as `pip-audit` there, and audit both the resolved `Backend/.venv` package set and the two requirement manifests. Do not install the tool into Boardly's runtime environment unless separately approved. No tooling was installed during this audit.
- Status: Python vulnerability audit **BLOCKED pending owner approval** to install the temporary audit tool. Production readiness remains unresolved; the clean npm audit does not cover Python dependencies.

## Python dependency security audit completed — 2026-10-25

- Confirmed interpreter state with `py -0p`: Python 3.14 points to `C:\Python314\python.exe`, which exists and runs as Python **3.14.7**. Python 3.13's WindowsApps executable also exists, but attempting to launch it returned **Access is denied**. The prior `Failed to find real location of C:\Python314\python.exe` could not be reproduced: the path currently exists and runs. No prior audit venv remained in the temp directory inventory, so its exact stale path/configuration cannot be inspected; the likely cause was an earlier temporary environment/launcher retaining an invalid base-interpreter reference. A fresh venv created by the verified 3.14 launcher runs correctly.
- Created `C:\Users\acer\AppData\Local\Temp\boardly-pip-audit-20261025` with the verified Python 3.14 interpreter. Installed `pip-audit` 2.10.1, `pip-system-certs` 5.3, and `pipdeptree` 4.2.9 only in that temporary venv. Audit cache and JSON reports are also outside the repository. No package was installed into `Backend/.venv`.
- TLS: pip-audit's initial default request failed certificate verification against PyPI (`unable to get local issuer certificate`). After enabling Windows system-CA integration only through the temporary venv, an HTTPS request to PyPI returned HTTP 200 with certificate verification enabled. No TLS verification was disabled; no system/global CA or pip configuration was changed.
- Commands completed: `pip-audit --path Backend/.venv/Lib/site-packages --format json`; `pip-audit -r Backend/Requirements.txt --format json`; and `pip-audit -r Backend/Requirements-dev.txt --format json`, all with a temp-only cache directory.
- Installed `Backend/.venv` result: **1 affected package, 2 identical vulnerability entries** (deduplicated below), all other installed distributions clean. `pytest==8.4.2` — **Moderate, CVSS 3.1 6.8**; `PYSEC-2026-1845`, `GHSA-6w46-j5rx-g56g`, `CVE-2025-71176`. The advisory describes unsafe `/tmp/pytest-of-{user}` handling on UNIX, potentially allowing local denial of service or privilege impact. It is relevant to Linux CI/test hosts; this audit ran on Windows. The dependency path is a direct test dependency installed in `Backend/.venv`, not a transitive runtime dependency.
- `Backend/Requirements.txt` result: **0 known vulnerabilities** in the resolved application dependency graph. `Backend/Requirements-dev.txt` result: the same pytest advisory above; all other resolved packages were clean. The dev manifest directly declares `pytest>=8,<9`; pip-audit resolved 8.4.2, and the affected range is below 9.0.3. `Requirements-dev.txt` includes `Requirements.txt`, so this is the test/development superset and the advisory is confined to pytest.
- Dependency path from the manifest: `Backend/Requirements-dev.txt` → direct `pytest>=8,<9` → `pytest==8.4.2` → advisory IDs above. `pipdeptree` found no installed package depending on pytest; it is a top-level test tool. The application-only manifest does not include pytest. The installed-environment and manifest results are separate: the installed environment was audited at its actual versions; manifest audits resolve candidates from the declared constraints and are not a lockfile/SBOM because no Python lockfile exists.
- Smallest safe remediation recommendation, **not applied**: review pytest 9 compatibility, then change only the dev constraint to admit the patched release (for example, `pytest>=9.0.3,<10`), reinstall in an approved future dependency-update task, and rerun tests plus all three audits. No application dependencies or manifests were changed during this audit.
- Safety and repository state: no `.env` or secret was opened, no application code, existing venv, requirements file, migration, or Git history was changed, and no production service/database was contacted. Existing uncommitted changes were preserved. The only repository edits for this task are this log entry and the checklist's Python dependency status row.
- Status: Python dependency audit **COMPLETED WITH A MODERATE TEST-DEPENDENCY FINDING**. This does not change the overall production-readiness status.

## Targeted pytest vulnerability remediation — 2026-10-25

- Reviewed `Backend/Requirements-dev.txt`, backend test imports, and pytest configuration/plugin files. The only pytest-specific dependency is the direct test requirement; no third-party pytest plugins or pytest configuration files were found. The suite uses standard fixtures and parameterization.
- Updated only `Backend/Requirements-dev.txt` from `pytest>=8,<9` to `pytest>=9.0.3,<10`, as approved. A pip dry run for `pytest==9.0.3` confirmed all its runtime requirements were already installed (`colorama 0.4.6`, `iniconfig 2.3.1`, `packaging 26.3`, `pluggy 1.7.0`, and `pygments 2.21.0`). Installed pytest **9.0.3** into `Backend/.venv` with `pip install --no-deps pytest==9.0.3`; no unrelated package was upgraded or installed.
- TLS remained enabled. The pytest wheel download and installation succeeded using the configured package index without temporary system-CA support. Vulnerability auditing used the previously verified temporary system-CA-enabled `pip-audit` environment; certificate verification was not disabled.
- `Backend/.venv/Scripts/python.exe -m pip check` — **PASS**, `No broken requirements found.`
- From `Backend/`, `.venv/Scripts/python.exe -m pytest -q -p no:cacheprovider` exited **0 with 42 skipped** because `BOARDLY_TEST_DATABASE_URL` was unset; no test cases executed, so this is not a passing backend test-suite result. From `Backend/`, `.venv/Scripts/python.exe -m pytest --collect-only -q -p no:cacheprovider` — **PASS**, 41 tests collected. Functional compatibility remains unverified until the database-backed suite can execute.
- Disposable database availability: the approved Docker launch command could not connect because the Docker Desktop engine pipe was unavailable. A local PostgreSQL Windows service was present but required a password; no password or `.env` value was sought or read, and no database was successfully accessed. No production service/database was contacted.
- `pip-audit` 2.10.1 — all commands exited **0** with **0 known vulnerabilities**: installed `Backend/.venv` (**41 distributions**, installed `pytest==9.0.3`); `Backend/Requirements.txt` (**31 resolved dependencies**, pytest absent); `Backend/Requirements-dev.txt` (**39 resolved dependencies**, manifest resolver selected `pytest==9.1.1`). The two pytest versions differ because the installed environment was intentionally set to the patched minimum while the open manifest range resolves its latest compatible release. The prior pytest advisory no longer appears in any audit scope.
- No application source, test, migration, database schema, Git history, or existing uncommitted changes were altered. No `.env` file or secret was read. Repository changes for this remediation are limited to `Backend/Requirements-dev.txt`, this checklist row, and this log entry; only pytest itself changed in `Backend/.venv`.
- Status: dependency vulnerability audit **PASS (0 findings)**. Backend functional tests were **NOT VERIFIED** due unavailable local test database; rerun them once a dedicated disposable PostgreSQL test database is available. Do not interpret clean dependency audits or successful collection as production readiness.

## pytest 9 backend test verification attempt — 2026-10-25

- Test configuration review: `Backend/tests/conftest.py` reads `BOARDLY_TEST_DATABASE_URL`, requires PostgreSQL on `localhost`, `127.0.0.1`, or `::1`, and requires the database name to contain `test`. It copies that URL into `DATABASE_URL` for the test process and applies Alembic migrations to `head`. `test_database_schema.py` has the same local-PostgreSQL and test-name checks. Do not point this at production or a database containing real owner/tenant records.
- Availability checks: `BOARDLY_TEST_DATABASE_URL` and `DATABASE_URL` were both unset. No Docker command was available; no PostgreSQL Windows service, `pg_isready`/`createdb` command, or standard PostgreSQL 17/18 server binaries were found. No suitable dedicated disposable PostgreSQL database was available.
- From `Backend/`, `.venv/Scripts/python.exe -m pytest -q -p no:cacheprovider` using installed **pytest 9.0.3** — exit **0**, **42 skipped**. Tests did **not** execute; pytest 9 functional compatibility is therefore **NOT VERIFIED**. The skip is caused by the missing test database URL, not a pytest failure.
- No database connection was made during this attempt. No Docker container was started, no production service was contacted, and no `.env` file or credentials were read or exposed. The prior Docker attempt in the preceding remediation log failed because the Docker Desktop engine was unavailable; this check also found no Docker command.
- No dependency changed during this verification, so `pip check` and `pip-audit` were not rerun. Existing successful audit results remain as previously recorded.
- Blocker and next step: enable Docker Desktop and the approved disposable PostgreSQL test-container path, or provision a dedicated isolated localhost PostgreSQL test database containing only synthetic data. Set `BOARDLY_TEST_DATABASE_URL` in the test process to its connection URL (the value may include credentials; configure it locally and do not paste it into chat). Then rerun the full backend suite and confirm non-skipped tests execute.
- Status: full backend test verification **BLOCKED pending an isolated PostgreSQL test database**. No application code, dependency, migration, or Git history was changed; existing uncommitted changes were preserved.

## pytest 9 test environment availability check — 2026-10-25

- `Get-Command docker` found Docker CLI **29.7.2** at the Docker Desktop install path. `docker version --format '{{.Client.Version}} {{.Server.Version}}'` printed the client version but failed because the Docker engine named pipe `npipe:////./pipe/docker_engine` was unavailable. No container was started. Docker/PostgreSQL Windows services were not found by the service check; no `pg_isready`, `createdb`, or standard PostgreSQL server binary was available. `BOARDLY_TEST_DATABASE_URL` and `DATABASE_URL` remain unset.
- No test or database connection was attempted because no isolated PostgreSQL test target was available. The prior full-suite outcome remains 42 skipped; pytest 9.0.3 compatibility is not verified.
- `Backend/.venv/Scripts/python.exe -m pip check` — **PASS**, `No broken requirements found.`
- Repeated `pip-audit` 2.10.1 against the installed backend environment and both requirement manifests, using the existing temporary audit environment and verified system-CA support: all commands exited **0**, **0 vulnerabilities** (41 installed distributions, 31 application requirements, 39 development requirements). No packages changed.
- Awaiting the owner to start Docker Desktop and confirm the engine is available, or choose another isolated local PostgreSQL test option. Do not connect to an unrelated local database or use credentials from project configuration.

## pytest 9 backend suite executed — 2026-10-25

- After the owner started Docker Desktop, `docker version --format '{{.Client.Version}} {{.Server.Version}}'` reported **29.7.2 / 29.7.2**. Existing containers were inspected before launch; the selected test name and localhost port were unused.
- Started an isolated PostgreSQL 18 container with tmpfs-only data, localhost-only port binding, and test-only trust credentials: `docker run --rm --name boardly-pytest9-test-db-20261025 --tmpfs /var/lib/postgresql --env POSTGRES_USER=boardly --env POSTGRES_DB=boardly_test --env POSTGRES_HOST_AUTH_METHOD=trust --publish 127.0.0.1:55435:5432 --detach postgres:18`. `docker exec boardly-pytest9-test-db-20261025 pg_isready -U boardly -d boardly_test` reported accepting connections. The database name includes `test` and contains only synthetic test data.
- From `Backend/`, ran `.venv/Scripts/python.exe` with a process-local Python wrapper that set `BOARDLY_TEST_DATABASE_URL` only in the pytest process, then called `pytest.main(['-q', '-p', 'no:cacheprovider'])`. The connection string was not printed or recorded. Result: **49 passed, 1 failed, 0 skipped** in **24.91s**. All 50 tests executed under installed **pytest 9.0.3**; no collection/plugin/runtime incompatibility was observed.
- The single failure is `tests/test_financial_api.py::test_income_expense_replacements_dashboard_and_audit_are_owner_scoped`: assertion at line 101 expected `rent_charges_due == "1000.00"`, got `"0.00"`. The test asks for a summary through **2026-10-24** while creating its rent charge during the **2026-10-25** run. The dashboard query filters `RentCharge.created_at < end_exclusive`; that charge was created after the query window and is excluded. This appears to be a fixed-date test window issue, not a pytest 9 compatibility failure. No test or application code was changed.
- Stopped only the container created for this run with `docker stop boardly-pytest9-test-db-20261025`; `--rm` removed it. A post-stop `docker ps -a` confirmed the unrelated `agrisenso-frontend`, `agrisenso-backend`, and `agrisenso-db` containers remained in their prior exited state.
- `Backend/.venv/Scripts/python.exe -m pip check` — **PASS**, no broken requirements. `pip-audit` 2.10.1 was rerun against installed packages and both manifests; all three commands exited **0** with **0 known vulnerabilities** (41 installed distributions, 31 application requirements, 39 development requirements). No dependencies changed.
- No `.env` files, secrets, production services, or production databases were accessed. Application code, tests, requirements, migrations, and Git history were not changed. Existing uncommitted changes were preserved; only this progress log and the checklist were updated for the result.
- Status: pytest 9 executes the backend suite, with **49 passing and one date-window test failure**. Do not report the backend suite as fully passing until the failing test or its date window is resolved in a separately authorized code/test task.

## Financial dashboard test date window corrected — 2026-10-25

- Diagnosis: the application behavior was correct. The approved reporting rules describe balances as of period end; the dashboard excludes charges with `created_at` at or after the exclusive end of the requested period. Rent receipts/reversals are counted by their event dates. The test created the charge and reversal during the October 25 run but requested a report ending October 24, so neither created event belonged in that as-of report. This was an inconsistent test window, not a financial calculation defect.
- Test-only change in `Backend/tests/test_financial_api.py`: retain the fixed baseline period dates and all financial, ownership, and audit assertions; derive the inclusive report start/end bounds from the UTC dates returned for the persisted charge `created_at` and reversal `reversed_at`, ensuring both records exist within the report period on any run date. The historical-summary assertions remain unchanged. No application calculations, routes, ownership checks, or migrations were modified.
- Fresh disposable database: started `postgres:18` as `boardly-financial-test-date-20261025` with `/var/lib/postgresql` on tmpfs, localhost-only port `55435`, test-only role `boardly`, and database `boardly_test`. A separate empty `boardly_full_test_20261025` database was created in the same disposable container for the full suite. `pg_isready` reported ready. `BOARDLY_TEST_DATABASE_URL` was set only inside each pytest process; its value was not printed or recorded.
- Focused test, from `Backend/`, via `.venv/Scripts/python.exe` process wrapper invoking `pytest.main(['-q', '-p', 'no:cacheprovider', 'tests/test_financial_api.py::test_income_expense_replacements_dashboard_and_audit_are_owner_scoped'])` — **1 passed**.
- Full suite, from `Backend/`, via `.venv/Scripts/python.exe` process wrapper invoking `pytest.main(['-q', '-p', 'no:cacheprovider'])` against the separate clean test database — **50 passed, 0 failed, 0 skipped** in **22.15s** using pytest **9.0.3**.
- `Backend/.venv/Scripts/python.exe -m pip check` — **PASS**, no broken requirements. `pip-audit` **2.10.1** against installed environment and both manifests: all commands exited **0**, **0 known vulnerabilities** (41 installed distributions, 31 app requirements, 39 dev requirements). No dependency changed.
- Against the clean full-suite database, `python -m alembic check` with `DATABASE_URL` scoped to the Alembic process — **PASS**, `No new upgrade operations detected.` No migration was added or modified.
- Stopped only `boardly-financial-test-date-20261025`; `--rm` removed it. Post-stop container listing confirmed the unrelated `agrisenso-frontend`, `agrisenso-backend`, and `agrisenso-db` containers remained exited and untouched.
- No `.env` files, secrets, production services, or production databases were accessed. Existing uncommitted changes and Git history were preserved. `Backend/tests/test_financial_api.py`, this progress log, and the checklist were the only repository files changed for this task.
- Status: focused financial test **PASS**; full backend suite **PASS (50/50, no skips)**; dependency consistency/audit and Alembic checks **PASS**. The earlier 49/1 run remains in this log as historical evidence and is superseded by this verified rerun.

## Final production-readiness audit and preview deployment plan — 2026-10-25

- Preserved pre-existing work. At audit start, `git status --short` showed only the existing modified files `Backend/tests/test_financial_api.py`, `docs/Boardly_Implementation_Checklist.md`, and this progress log. The financial test fixture reflects the already approved date-window correction; no application code, dependencies, migration, or Git history was changed for this audit.
- Read `AGENTS.md`, implementation checklist, progress log, `docs/Architecture.md`, project overview, requirements, roadmap, `Backend/README.md`, package metadata and relevant auth/settings/database/logging/frontend API source. `docs/Tech_Stack.md` is absent; the similarly named `docs/Teck_Stack.md` is stale and contradicts current implemented features. Existing docs also include older status statements superseded by later evidence. This is documentation drift, not evidence of missing implementations.
- Current JavaScript audit: `NODE_OPTIONS=--use-system-ca npm.cmd audit --json` — **PASS**, 78 dependencies and 0 vulnerabilities (all severity levels), exit 0. TLS certificate verification remained enabled. No `npm audit fix` or install ran.
- Current Python audits: temporary audit environment, with cache redirected to its existing temp area, ran `pip-audit` on `Backend/Requirements.txt`, `Backend/Requirements-dev.txt`, and `Backend/.venv/Lib/site-packages` — each reported **No known vulnerabilities found**. The first attempt failed before audit because pip-audit tried creating its default cache under a protected user path; it was rerun successfully with a temp cache. The backend environment's `pip check` success is the latest recorded result (no dependency changes since), not rerun during this audit.
- Test evidence was verified from this log, not rerun: full backend suite after the date-fixture correction on 2026-10-25, pytest 9.0.3, disposable PostgreSQL: **50 passed, 0 failed, 0 skipped**; focused test **1 passed**; Alembic check **no new upgrade operations detected**. Frontend build, typecheck, lint and browser E2E pass are recorded from 2026-10-24. This audit did not repeat them; no application source or dependency changed after those checks.
- Audited launch status and appended the current evidence table and prioritized preview/launch checklist to `docs/Boardly_Implementation_Checklist.md`. Summary: authentication/session/CSRF/owner isolation and audits are verified within local test scope; account recovery/lifecycle, backup/restore and monitoring are failed; production config/hosting/database, privacy decisions and rollback are pending; production readiness is **FAILED**.
- Source observations: production mode defaults to secure `__Host-` session cookie, `HttpOnly`, `SameSite=Lax`, path `/`; configured origins are exact and wildcard is rejected, but production origins are unset. Frontend currently defaults its API URL to localhost. API has safe structured request logs and a static `/health`, but no retained monitoring/alerts or DB readiness check. No privacy notice, approved retention schedule, account recovery/deletion implementation, hosting manifest, deployment runbook or recovery drill was found. Tenant UI explicitly requires fictional data until notice/schedule approval.
- Proposed (not deployed): Vercel Preview static frontend + Render FastAPI web service + paid managed PostgreSQL in Singapore/private networking, synthetic-only preview records and separate databases. Prefer same-site custom domains or a same-origin Vercel API rewrite to preserve current `SameSite=Lax` credentials; configure exact CORS and backend-only secrets. Run Alembic as a controlled release step, after backup and before traffic. A Vercel Python function plus external managed Postgres is an alternative requiring compatibility, connection-pool, region, backup and cost validation.
- Cost evidence checked on official provider pages on 2026-10-25: Vercel Pro $20/user/month with usage credit; Hobby is personal/non-commercial only. Render's official example starts around $13/month for paid web + basic PostgreSQL before storage/usage/tax; free Postgres expires after 30 days and has no backups. These are planning estimates and must be rechecked before purchase.
- Privacy review links added in checklist point to Philippine NPC guidance on data-subject rights and DPA implementing rules. No legal-compliance determination was made; obtain qualified local review of actual processing, retention, notice and response obligations before collecting tenant data.
- No production services/database, `.env` file, secret, install, deployment, or application change was accessed/performed. Only the checklist and progress log were edited by this audit. No commit/push/reset/discard occurred.
- Status: read-only audits **PASS**; latest recorded test/build evidence **PASS** at dates above; production readiness **FAILED** pending the blockers listed in the checklist. Await owner review before deployment.

## Preview deployment plan refined — 2026-10-25 (planning only)

- Re-inspected repository status, frontend API configuration, Vite/package scripts, FastAPI entry point, Python requirements, settings/security/CORS, database engine, model/migration configuration, and deployment files. Existing changes remain: `Backend/tests/test_financial_api.py` plus the two docs. No `.env` files were accessed. There is no `vercel.json`, `render.yaml`, Dockerfile, or Python dependency lock file. Vite builds to `dist`; backend entry point is `app.main:app` with working directory `Backend`; Alembic environment reads `DATABASE_URL` directly. Latest migration head is `f4d2a7c91b60` after one base and four additive revisions.
- Recommended flow refined to Vercel same-origin API rewrite (`/api/*`) → Render FastAPI → same-region private Render PostgreSQL. This avoids cross-site `SameSite=Lax` cookie limitations and custom-domain cost. Use one stable Vercel branch Preview alias, exact `BOARDLY_CORS_ORIGINS`, existing credentials/CSRF behavior and no API caching. Keep Render API direct access and open registration in mind; Vercel deployment protection alone would not secure the direct API origin.
- Exact proposed changes are documented in the checklist: frontend API base defaults to relative same-origin in deployed builds (local Vite dev retains localhost); add a Vercel rewrite; add a DB-aware `/ready` route while preserving static `/health`; pin the Render Python version and create a hashed runtime requirements lock; set the Render root/build/start/pre-deploy/health commands. No code/config change was made in this planning phase.
- Environment names recorded using placeholders only: Vercel optional `VITE_API_BASE_URL`; Render backend `BOARDLY_ENV=production`, exact `BOARDLY_CORS_ORIGINS`, preview-only `BOARDLY_RATE_LIMIT_HMAC_KEY`, preview-only `DATABASE_URL` using `postgresql+psycopg://`, and pinned `PYTHON_VERSION`; Render supplies `PORT`. The frontend variable is public; all database and HMAC values remain backend-only. Avoid printing populated secrets.
- Database plan: create a separate paid persistent preview PostgreSQL database in Singapore, use internal same-region connectivity, do not enable broad external access, run `python -m alembic upgrade head` as the controlled pre-deploy command, then check readiness and synthetic-data smoke flows. Do not use local test DB, production DB/credentials, or automatic app-startup migrations.
- Preview costs investigated on official pages: Vercel Pro $20/month with $20 usage credit; Render example about $13/month for paid always-on web + basic PostgreSQL before storage/usage/tax; estimated base about $33/month plus variable cost/tax. Vercel Hobby terms restrict it to personal/non-commercial use; Render free PostgreSQL expires after 30 days and lacks managed logical backups. Confirm latest tier, PITR retention (currently 3 days on Hobby workspace / 7 days Pro+), bandwidth, storage and tax before purchase. No account was connected and no paid resources were created.
- Planning detail: use provider dashboard setup only after approval; if invite-only preview is wanted, implement backend-side gating because platform password protection alone does not protect direct API access. Preview may defer public-launch recovery/lifecycle, final privacy schedule, full incident monitoring and production recovery drills only with synthetic data and accepted limited access. Keep manual restore/export, migration/rollback instructions and an explicit test-only notice. Public launch blockers remain mandatory.
- No deployment, external service connection, service setting, app/config change, package installation, commit, push, reset or discard occurred. Progress/checklist documentation was updated only. Await owner review and explicit authorization before implementing deployment changes or incurring costs.
## Preview deployment preflight verified â€” 2026-10-25

- Read-only inventory confirmed modified tracked files: `Backend/tests/test_financial_api.py`, `docs/Boardly_Implementation_Checklist.md`, and this log. No non-ignored untracked files. `.obsidian/` is tracked and clean. Ignored local state includes `.env` (not accessed), virtual environments, caches, `node_modules/`, `dist/`, and `debug.log`; preserved all state and history.
- Verified source behavior: `/api/v1/...` paths, credentialed fetch, CSRF header, exact backend Origin check, and production `__Host-` Secure/HttpOnly/SameSite=Lax cookie. Vercel's documented external rewrite preserves request URL visibility and is not cached by default, but cookie/Origin/CSRF behavior requires an approved live integration test.
- Preview is currently public if deployed as-is: registration is open and the Render origin is independently reachable. Recommended invite-only model requires both Vercel Deployment Protection and a backend allowlist/invite gate; implementation is security-sensitive and not approved or changed. Vercel Authentication is available without its password add-on; password protection costs $20/month/project on Pro.
- Required database is a new persistent preview PostgreSQL instance, distinct from local disposable test DB and future production DB; synthetic data only. No service/database connection or resource creation occurred.
- Updated cost planning from current official docs: Vercel Pro $20/month/user + Render's example baseline about $13/month = ~$33/month before usage/storage/egress/tax; add ~$20/month if selecting Vercel Password Protection (= ~$53 baseline). Actual charges require dashboard quote confirmation. Paid Render Postgres PITR: 3-day workspace Hobby / 7-day Pro+; restore creates a separate instance. Roll back app versions independently, and restore/repoint DB separately if migration/data recovery is needed; no recovery drill performed.
- No app/config files changed, tests run, secrets printed, external services connected, resources created, deployment, commit, or push. This entry and the checklist preflight section are the only preflight documentation edits. Await owner approval of access boundary and spend, then separate explicit deployment authorization.

## Invitation lifetime restored to 24 hours — 2026-11-04

- Restored the invitation-token lifetime from 5 hours to 24 hours in `Backend/app/maintenance.py` at the owner's request. This changes the invitation expiry only; the separate 24-hour login-rate-limit record retention remains unchanged.
- Updated the focused invitation test and `Backend/README.md` to reflect the 24-hour lifetime.
- `pytest -q -p no:cacheprovider tests/test_owner_invitations.py` collected all 10 focused tests, but all were skipped because no isolated PostgreSQL test database was configured in this run. No passing database-backed result is claimed.
- Historical status at this entry: no document-verification upload system, reviewer dashboard, verification status model, badge, or dashboard-access gate had been implemented yet. This status was superseded by the implementation recorded in the later “Owner verification submission and reviewer dashboard implementation — 2026-11-04” entry below.
- Next approved design input still required before collecting documents: exact document types, reviewer roles, retention/deletion period, rejection/appeal rules, and storage/provider decision.

## Private owner access and verification permission foundation — 2026-11-04

- Implemented the approved separation between private owner access and public verification: new owners default to `unverified`; authenticated owners retain access to their own private workspace; a reusable backend `require_verified_owner` dependency now rejects unverified owners for future public or renter-facing operations with HTTP 403.
- Added owner verification status values: `unverified`, `documents_submitted`, `under_review`, `needs_more_information`, `verified`, `rejected`, and `suspended`. The new additive migration is `Backend/migrations/versions/c4f7a1b8e902_add_owner_verification_status.py` and defaults existing/new owners to `unverified`.
- Authentication and session responses now expose `verification_status` and `is_verified`. The authenticated owner workspace displays `Verified Owner` or `Unverified Owner`; no verified badge or public listing access is granted by the frontend alone.
- No document upload, document storage, reviewer dashboard, reviewer role, public listing endpoint, or verification approval workflow was implemented in this phase.
- Verification: Python `py_compile` for changed backend/migration files **PASS**; `npm.cmd run build` **PASS** with the existing large-chunk advisory; `npm.cmd run lint` **PASS**; pytest collection **PASS (51 collected)**; `git diff --check` **PASS**. Docker/PostgreSQL was unavailable, so migration execution and database-backed tests remain unverified.
- Phase status: private/public permission foundation **IMPLEMENTED, locally syntax/build verified, database verification pending**. Document collection and staff review remain **PLANNED** pending approved document types, reviewer roles, retention/deletion rules, appeal rules, and storage/scanning decisions.

## Owner verification submission and reviewer dashboard implementation — 2026-11-04

- Owner-approved document policy: collect only a National ID and business permit for the first verification version; retain documents for 30 days after a final review decision.
- Added verification case, document metadata, review decision, and platform-role models plus the additive migration `Backend/migrations/versions/c4f7a1b8e902_add_owner_verification_status.py`. Owner accounts default to the `owner` role; reviewer access requires an explicitly assigned `verification_reviewer` or `verification_admin` role and is not self-service.
- Added owner endpoints for verification status, National ID/business-permit upload, and submission. Added reviewer endpoints for case queue, secure authenticated document access, and approve/reject/request-more-information/suspend decisions. Approval requires both required document types and records a 30-day retention deadline.
- Added private development/staging file storage with randomized storage keys, path traversal protection, PDF/JPEG/PNG signature checks, a 10 MB limit, sanitized filenames, SHA-256 metadata, and a maintenance cleanup command. The current local storage is not yet production-approved; production requires encrypted access-controlled object storage and malware scanning.
- Added owner verification UI and a separate reviewer dashboard. Unverified owners retain private workspace access; reviewer roles are routed to the review dashboard; verification status controls future public features through the backend dependency.
- Added `python-multipart` to `Backend/Requirements.txt` for multipart uploads and ignored the private document directory in `.gitignore`.
- Verification after this phase: Python syntax checks **PASS**; frontend build **PASS** with the existing large-chunk advisory; frontend lint **PASS**; Problems checks **PASS** for changed frontend files; pytest collection **PASS (54 collected)**; `git diff --check` **PASS**. Docker/PostgreSQL was unavailable, so migrations, uploads, reviewer decisions, retention cleanup, and database-backed tests remain unverified.
- Remaining security/operations work: run the complete workflow against isolated PostgreSQL, add malware scanning, choose production object storage, verify backup/restore and deletion, provision reviewer accounts through an approved administrative process, add reviewer assignment/appeal controls, and perform privacy/security review before real documents are accepted.

## User-facing API error handling refinement — 2026-11-04

- Updated the shared frontend API error boundary so known client/request errors show the specific actionable message returned by the API, including field-level validation details.
- Unexpected client/developer exceptions and server-side HTTP 5xx details are no longer displayed verbatim to users; users receive a safe action-specific message and internal server details are kept out of the UI.
- Applied the behavior to authentication, public listings, property/room management, tenant, finance, and verification screens. Network failures also receive a clear connection message.
- Validation: `npm run build` **PASS** (existing Vite large-chunk advisory); `npm run lint` **PASS**; `git diff --check` **PASS** (Git emitted existing line-ending notices only).
- No backend/API contract, security configuration, or data handling policy changed. Browser end-to-end testing was not run.

## Roadmap and implementation status synchronized — 2026-11-04

- Updated `docs/Development_Roadmap.md` to show Phases 1–2 implemented for the current scope and Phase 6 in progress, with connected owner/public listing work separated from mock previews and unfinished renter actions.
- Corrected `docs/Architecture.md` and `docs/Teck_Stack.md` to reflect the actual root frontend and implemented backend, current API-backed owner/public listing paths, verification database-test limitation, and remaining production blockers.
- Remaining work: renter stay requests and messaging have no implemented API contract; the owner dashboard preview still uses mock data; browser E2E for connected screens is pending; the newest verification workflow requires isolated PostgreSQL test execution; production hosting, account recovery, privacy decisions, backups, monitoring, and rollback remain incomplete.
- Added a Playwright regression test for actionable validation errors, safe server-error messages, hidden unexpected developer exceptions, and readable network failures. The full `npx playwright test tests/e2e/frontend-mode.spec.ts` run initially exposed an incomplete verification response in the test fixture; corrected the fixture to match the backend response contract, then reran: **8 passed, 0 failed**.
- Latest application build and lint results for the error-handling implementation are recorded in the previous section. The current additions to the test fixture and documentation were validated by the successful full frontend-mode E2E run and final diff check.

## Security review fixes — 2026-11-04

- Fixed reviewer logout: the shared logout endpoint now accepts any authenticated user (still requiring CSRF), revokes that session, and clears its cookie. The reviewer dashboard calls the backend before returning to sign-in and keeps the reviewer view open with an error if logout fails.
- Fixed verification bypass: unverified owners may still create/edit private draft properties, but cannot create or change a property to `active`. Public listing results additionally require the associated owner to be verified, hiding stale active rows as a server-side backstop.
- Added backend regression tests for reviewer logout revocation/cookie clearing and unverified-owner publication/visibility, plus a Playwright regression test for the reviewer logout flow.
- Validation: `npm run build` **PASS**; `npm run lint` **PASS**; `npx playwright test tests/e2e/frontend-mode.spec.ts` **PASS (9/9)**; targeted Python `py_compile` **PASS**; `git diff --check` **PASS** (line-ending notices only). The two targeted PostgreSQL tests were **SKIPPED** because `BOARDLY_TEST_DATABASE_URL` was not configured; backend behavior therefore still needs the required isolated PostgreSQL run.
- No production configuration, storage policy, retention rule, or unrelated worktree changes were modified.

## Local database schema setup — 2026-11-04

- Configured development-only loading of the repository-root `.env` database variables, safe PostgreSQL/psycopg URL construction, and shared URL resolution for Alembic. Production continues to require process-injected database credentials.
- Added `Backend/app/db/queries.py` with a read-only `SELECT 1` readiness query and the `/ready` endpoint. Connection failures return a generic 503 without disclosing database details.
- With explicit owner approval, applied the seven-revision Alembic chain to the confirmed local development database. The database now contains all 20 modeled application tables at revision `c4f7a1b8e902`; no application records were inserted.
- Read-only schema inspection verified all 20 tables and key composite owner-scope foreign keys. Alembic initially found a verification-case unique-constraint naming mismatch; with separate approval, aligned the model constraint name to the already-applied migration. `alembic check` then reported no new upgrade operations.
- Validation: database configuration/readiness tests **PASS (6/6)**; configured database `SELECT 1` **PASS**; `/ready` **HTTP 200**; Python syntax check **PASS**; `git diff --check` **PASS**.
- Not run: backend integration tests against an isolated test database. The development database was not used for tests that insert records. No production database, deployment configuration, or data migration was performed.

## Owner-isolation test validation — 2026-11-04

- With approval, created the dedicated local `BOARDLY_TEST` database and applied the schema migrations there; tests use synthetic data only.
- Cross-owner API tests initially exposed that registration limiter keys (`registration_account` / `registration_source`) exceeded the `login_attempts.key_type` column length. With approval, widened the model and added migration `ea73c4d2b961`; it was applied only to `BOARDLY_TEST`.
- The same test run exposed an unconditional one-second initial registration cooldown that blocked two-owner tests from registering back-to-back. With approval, new registration limiter rows now use `next_allowed_at=now`; the existing account/source count limits, 15-minute window, and login throttling remain unchanged.
- Added a regression test for immediate registration limiter checks. Corrected two invitation test-fixture assumptions: refresh a stale ORM object after API updates, and keep an expired invitation's expiry later than its creation timestamp.
- Validation: focused cross-owner API and database constraint tests **PASS (10/10)**. Related invitation/schema/verification tests **25 passed, 2 failed** because this persistent test database contains synthetic records from prior runs: a fixed token hash collides with an earlier fixture, and a public-listing test assumes the database has no pre-existing listings. These are test-isolation limitations; those two cases need rerunning against a fresh empty dedicated test DB or fixture updates.
- Database scope: local development `BOARDLY` remains at revision `c4f7a1b8e902`; `BOARDLY_TEST` is at `ea73c4d2b961`. The new limiter migration has not been applied to `BOARDLY` or production. Production remains unconfigured.

## Development database limiter migration — 2026-11-04

- Owner explicitly approved applying migration `ea73c4d2b961` to the local development database `BOARDLY`.
- Applied the additive migration from `c4f7a1b8e902` to `ea73c4d2b961`. It widens only `login_attempts.key_type` from `VARCHAR(16)` to `VARCHAR(32)`; existing rows are retained. No test records were inserted, and no production database was contacted.
- Verified both `BOARDLY` and `BOARDLY_TEST` report revision `ea73c4d2b961`. `alembic check` against `BOARDLY` and `BOARDLY_TEST` reported **No new upgrade operations detected**.
- Python syntax checks for the limiter/model/migration/test files and `git diff --check` passed. No database-writing integration tests were run against `BOARDLY`; previously recorded persistent test-database fixture failures remain unresolved.
- Production remains unconfigured and untouched.

## Public landing-page QR code — 2026-11-10

- Added `public/boardly-landing-qr.png`, a printable PNG QR code that points to the public Boardly landing page at `https://ubiquitous-platypus-bfb46e.netlify.app/`.
- The QR target is the landing page, not a dashboard. Dashboard previews and owner sign-in are separate app flows.
- Documented the QR asset and destination in `README.md`.
- Validation: generated PNG independently decoded to the exact landing-page URL using ZXing; frontend build/typecheck and lint passed. A physical phone-camera scan was not performed.

## Authenticated renter stay requests — 2026-11-20

- Owner-approved design: renters require accounts; requests store renter name, E.164 phone, selected property/room, optional message, status, and owner response. Owners can only view or decide requests for their own properties; renters can only view or cancel their own pending requests.
- Added renter-role sessions and registration, the `stay_requests` model/migration, room/property availability validation, renter request history, owner accept/decline endpoints, and room reservation when an owner accepts.
- Connected the renter workspace to live listings and request APIs. Added the authenticated owner Stay requests section with refresh, accept, and decline actions.
- Added frontend E2E coverage for renter registration and request submission, plus backend authorization/availability tests. Frontend build, diagnostics, TypeScript/Python compilation, and the focused renter E2E test passed.
- Backend PostgreSQL test execution was attempted from the correct Backend directory but hung during database setup, so the new migration/API tests are not claimed as passed. The process was stopped safely. A fresh isolated test database run remains required.
- Remaining before production: owner response UX refinement, renter messaging, request spam protection, retention/deletion rules, privacy-policy review, and full backend PostgreSQL validation.

## Authenticated owner dashboard data connection â€” 2026-11-20

- Connected the authenticated owner dashboard to owner-scoped backend summary, property, room, and receipt data while keeping the seeded owner preview separate and explicitly mock-only.
- Added optional `property_id` filtering to the financial summary endpoint with an owner-ownership check. Dashboard occupancy, room counts, financial totals, and property statistics now update for the selected property.
- Added `GET /api/v1/dashboard/recent-payments` for receipt-level payment activity, including the actual received date and net amount after reversals. The endpoint filters every joined record by the authenticated owner and optional owned property.
- Added frontend loading, error, empty, property-selection, and refresh states. Added backend and frontend regression coverage for property-scoped summaries and receipt-level recent payments.
- Validation: focused backend financial tests **PASS (2/2)** using disposable local database `boardly_dashboard_test`; dashboard frontend E2E tests **PASS (2/2)**; frontend build, diagnostics, Python compilation, and `git diff --check` **PASS** (line-ending notices only).
- Remaining work: run the broader backend suite against a fresh isolated database, refine any remaining mock labels in connected screens, and continue production-readiness work for deployment, recovery, privacy, monitoring, and backup procedures.

## Broader backend suite and property-selection validation — 2026-11-20

- Added a frontend regression test proving that the authenticated owner dashboard sends the selected `property_id` and updates occupancy and rent-received metrics for the selected property.
- Created a fresh disposable local database, `boardly_full_test_20261120`, for broader backend validation. No production database or production records were used.
- Full `python -m pytest tests -q` result: **53 passed, 24 failed**. This is not a clean suite pass and is not being represented as production-ready.
- Observed failures included a `NameError` in `tests/test_auth_api.py` at the registration assertion, CORS/auth-origin expectation failures, and repeated `429 Too many sign-in attempts` responses after limiter state accumulated across the suite. These require test-fixture/configuration isolation and follow-up; they were not silently changed during this task.
- The focused financial tests remain **PASS (2/2)**, dashboard frontend E2E coverage is now **PASS (3/3)**, and the frontend build/diagnostics and Python compilation remain **PASS**.
- Next recommended validation: isolate rate-limiter state per backend test/module, correct the failing auth test fixture/expectations, and rerun the complete backend suite before relying on it as a release gate.

## Backend test isolation completed — 2026-11-20

- Added a PostgreSQL test fixture reset that clears owner-created records before each test while preserving migration-seeded subscription-plan catalog rows. This prevents registration/rate-limit state from leaking between test functions without changing production behavior.
- Corrected the registration test’s undefined response assertion and aligned the origin test fixture with the required invitation payload.
- Updated stay-request fixtures to verify the synthetic owner before publishing an active property, matching the implemented owner-verification rule.
- Ensured the app is initialized with development CORS settings during test collection so preflight assertions exercise the intended test configuration.
- Rebuilt the disposable `boardly_full_test_20261120` schema from migrations after the initial reset removed seeded catalog rows. No production database or records were touched.
- Validation: focused auth/invitation tests **PASS (29/29)**; focused CORS/stay-request tests **PASS (3/3)**; complete backend suite **PASS (77/77)**.
- Remaining limitation: this validates the local backend against disposable PostgreSQL only. Production deployment, hosted database recovery, monitoring, and privacy/security review remain outstanding.

## Authenticated owner persistence E2E validation — 2026-11-20

- Repaired the real owner-workflow E2E harness so it uses the project virtualenv, explicitly starts connected mode, creates synthetic invitation-only owner accounts in the disposable database, and follows the current workspace navigation.
- Added local disposable PostgreSQL support for the test harness while retaining strict localhost/database targeting. Production application configuration was not changed.
- The workflow verifies browser reload persistence and backend stop/start persistence for property, room, tenant, rent charge, receipt, income, expense, and audit records, plus owner isolation, CSRF rejection, and expired-session behavior.
- Validation: `npm.cmd run test:e2e -- tests/e2e/owner-workflow.spec.ts` **PASS (1/1, 46.7s)** against local disposable `boardly_test`; no production database was used.
- Remaining limitation: this is a local integration verification. Hosted deployment, production database recovery, monitoring, and privacy/security review remain outstanding.

## Remaining mock-data boundary reviewed — 2026-11-20

- Reviewed the remaining mock-data operations against the approved backend contracts.
- Confirmed that the authenticated owner workspace uses live APIs for the dashboard summary, owner properties and rooms, tenants and assignments, financial records, stay requests, and verification. Authenticated renter listing discovery and stay-request history also use live APIs.
- Kept the separate seeded owner/renter preview intentionally mock-only. Messaging, AI assistant responses, profile/settings persistence, report export, and owner listing-management actions do not currently have approved backend contracts, schemas, or authorization rules; converting them would require a separate design and owner approval.
- Validation: `npm.cmd run build` **PASS** with the existing Vite large-chunk advisory; full `tests/e2e/frontend-mode.spec.ts` **13/14 passed**, with one transient temporary-Vite navigation timeout; the isolated failed test **PASS (1/1)** on retry. Connected dashboard, property scoping, renter, logout, reviewer, and API-error coverage passed.
- No production credentials, production database, security configuration, privacy policy, or unsupported API contract was changed.

## Production-style container definitions — 2026-11-20

- Added a root frontend `Dockerfile`, a non-root FastAPI `Backend/Dockerfile`,
  `compose.yaml`, Nginx routing, and Docker ignore files for local/staging
  validation.
- The compose stack contains PostgreSQL, a one-shot Alembic migration service,
  the backend, and the frontend. The frontend is exposed on localhost port
  8080 by default and `/api/` is proxied internally to FastAPI.
- Database credentials and the rate-limit signing key are required through the
  local environment and are never copied into images or committed to source.
  `.env.example` contains placeholders only; no real `.env` values were read,
  printed, or added to the project.
- Verification uploads use a private non-root container directory for this
  local/staging image. Encrypted production object storage, malware scanning,
  backups, monitoring, HTTPS, and secret-manager configuration remain pending.
- Validation: `git diff --check` passed. Docker client inspection confirmed the
  Docker daemon is unavailable in this environment, so the image build and
  `docker compose up` were not run. No production services or credentials were
  touched.
- Follow-up run: `docker compose up --build` was attempted without a local
  `.env` or process environment values and was safely rejected during Compose
  interpolation because `POSTGRES_PASSWORD` and
  `BOARDLY_RATE_LIMIT_HMAC_KEY` are required. No image build, container start,
  database connection, or secret exposure occurred.

## Container environment mapping reviewed — 2026-11-20

- Inspected the repository-root `.env` without printing any values. It contains
  six non-empty variables, including `BOARDLY_DB_PASSWORD` and
  `BOARDLY_RATE_LIMIT_HMAC_KEY`.
- Updated `compose.yaml` to consume the existing `BOARDLY_DB_*` names and to
  force the container database host to the internal `db` service. Secret values
  remain outside source control and were not included in this log.
- Validation: Compose interpolation now succeeds using the ignored `.env`.
  `docker compose up --build` reaches Docker startup but cannot connect to the
  local Docker engine because the `docker_engine` pipe is unavailable. No
  containers were started and no environment values were printed.
- Retry: Docker Compose was run again using the ignored `.env` as requested;
  the same Docker engine connection error occurred before any image build or
  container startup. No `.env` value was exposed or written to the repository.

## Docker frontend build-context permission issue — 2026-11-20

- Reproduced the frontend build attempt and inspected the root build context.
- The root `.dockerignore` excluded `Backend/.pytest_cache` but did not
  explicitly exclude the repository-root `.pytest_cache` or virtualenv paths.
  On Windows, Docker can fail while traversing a protected cache directory
  before the build begins.
- Added explicit root and recursive exclusions for `.pytest_cache` and `.venv`.
- The retry progressed past the earlier Docker-engine connection issue but
  reported a separate Docker credential-helper failure (`A specified logon
  session does not exist`). This is a Docker Desktop credential configuration
  issue, not an application or secret-file error.
- After the ignore-rule fix, `docker compose build frontend` no longer reports
  the `.pytest_cache` access-denied error. It still stops at Docker's
  credential helper before pulling the public base image.
- Retest after the Docker Desktop restart: the Docker client remains installed,
  but no server version is available and the `docker_engine` named pipe cannot
  be reached. The frontend build therefore still cannot start. The build
  context permission fix remains applied.

## Nginx frontend asset MIME fix — 2026-11-20

- Confirmed that the frontend image copied Vite's generated `dist` files into
  `/usr/share/nginx/html`, including the JavaScript and CSS assets referenced by
  `index.html`.
- Found the root cause of the blank page: the custom `nginx.conf` did not
  include `/etc/nginx/mime.types`, so JavaScript and CSS responses defaulted to
  `text/plain`. Its SPA fallback could also return `index.html` for a missing
  asset request.
- Added the MIME include and an `/assets/` route that returns `404` for missing
  files and enables immutable caching for hashed Vite assets. SPA fallback
  remains enabled for application routes.
- Docker rebuild/browser verification remains pending until the Docker engine
  is available.
- Static validation: Compose configuration and `git diff --check` pass. The
  frontend rebuild attempt remains blocked by Docker's credential helper
  (`A specified logon session does not exist`) before the image build starts.

## Frontend blank-page configuration review — 2026-11-20

- Re-inspected `Dockerfile`, `nginx.conf`, `vite.config.ts`, the generated
  `dist/index.html`, and the generated asset directory.
- Confirmed that the Dockerfile copies `/app/dist` to Nginx's document root,
  Vite generates root-relative `/assets/...` URLs, and every referenced JS/CSS
  file exists in the build output.
- Confirmed the Nginx MIME mapping and strict asset route fix is present. No
  additional Dockerfile or Vite change was necessary.
- Validation: `npm.cmd run build` **PASS**. The existing Vite large-chunk
  advisory remains non-blocking. Live browser verification requires rebuilding
  the Docker image after the Docker engine credential issue is resolved.

## Live container UI verification — 2026-11-20

- Docker access was restored through the local Docker engine and the frontend
  image built successfully with the corrected Nginx configuration.
- PostgreSQL and FastAPI started healthy; the frontend served `index.html` with
  HTTP 200, JavaScript with `application/javascript`, and CSS with `text/css`.
  Missing assets returned 404 instead of the SPA fallback.
- The remaining UI message is a separate configuration issue: the production
  Vite build receives a local HTTP API origin, while frontend validation allows
  HTTP only during Vite development mode. The application therefore keeps
  connected mode safe and refuses to send requests.
- Proposed next change: use same-origin `/api` requests through Nginx in the
  container, accepting a relative API base without weakening HTTPS validation.
  This requires owner approval because it changes the authenticated API-origin
  configuration and validation contract.
- Compose run verification: `docker compose up -d` completed with PostgreSQL
  healthy, FastAPI healthy, frontend healthy, and migrations exited
  successfully. The live browser page loads but displays the expected
  connected-mode unavailable message until the approved same-origin API
  configuration is implemented.
