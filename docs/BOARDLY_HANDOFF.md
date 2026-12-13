# Boardly — Handoff for the Next AI Assistant

## 1. Project overview

Boardly is a boarding-house management and discovery platform for owners and renters. The primary user group is boarding-house owners who need to manage properties, rooms, tenants, payments, income, expenses, and estimated profit. Secondary users are renters looking for suitable boarding houses.

The current verified stack is:
- Frontend: React + TypeScript + Vite
- Frontend mapping: Leaflet + React Leaflet
- Backend: Python + FastAPI
- Data model target: PostgreSQL for production persistence (not yet implemented)
- Current app state: prototype/demo frontend and lightweight in-memory backend; not a production-secure system

## 2. Current project state

### Frontend state
- The app is under [src/app/App.tsx](../src/app/App.tsx) and is a demo owner/renter dashboard with mock business data.
- A property setup flow exists in [src/features/properties/OwnerPropertySetup.tsx](../src/features/properties/OwnerPropertySetup.tsx).
- The app includes demo data for tenants, rooms, expenses, listings, payment interactions, and property search UI.
- The map/listing area uses mock listing content and a map component in [src/features/listings/PropertyMap.tsx](../src/features/listings/PropertyMap.tsx).
- The app includes auth demo UI in [src/features/auth/AuthExperience.tsx](../src/features/auth/AuthExperience.tsx), but it is not a real authenticated backend flow.

### Backend state
- The backend entry point is [Backend/app/main.py](../Backend/app/main.py).
- The app exposes `/` and `/health` endpoints and includes lightweight demo property and room endpoints.
- The current backend stores data in an in-memory dictionary, not PostgreSQL.
- The current property and room API uses a demo owner header (`X-Owner-Id`) instead of a real auth session or user identity model.
- The backend has no database connection, migrations, authentication layer, or production security settings.

### Mock data and demo behavior
- The frontend still contains mock data for dashboards, listings, payments, and conversations.
- The payment UI is a demo and not a real payment verification or settlement flow.
- The AI assistant interface is still a predefined demo flow, not a connected production service.

## 3. Verified accomplishments

Only work supported by actual test results is listed here.

VERIFIED:
- Frontend build passed using `npm run build`.
- Backend Python syntax validation passed using `python -m compileall Backend/app`.
- FastAPI `/` and `/health` endpoints passed live checks on port 61870.
- The local Python environment was recreated and project-defined backend dependencies were installed from [Backend/requirements.txt](../Backend/requirements.txt).
- The property-flow cleanup matched the approved MVP direction and did not break the frontend build.

NOT VERIFIED:
- Real PostgreSQL persistence.
- Real authentication and session handling.
- Production authorization and security enforcement.
- Database-backed API correctness.
- Deployment readiness.

PENDING:
- Final backend persistence migration to PostgreSQL.
- Real user registration and login implementation.
- Session cookie and security configuration review.
- Full end-to-end feature validation.

BLOCKED:
- Live database connection, because PostgreSQL is not configured or approved for this phase.
- Production security review, because the architecture still requires explicit approval before security-sensitive changes.

## 4. Recent changes

### Files changed in the current verified work
- [src/features/properties/OwnerPropertySetup.tsx](../src/features/properties/OwnerPropertySetup.tsx)
  - Removed latitude and longitude from the property create flow to match the approved MVP.
  - Kept the property status model aligned with the approved values.
  - Removed the property-fetch state pattern that caused a React warning in the current demo flow.
- [Backend/app/main.py](../Backend/app/main.py)
  - Removed latitude and longitude fields from the property creation model and response serialization.
  - Kept the demo owner property-and-room flow consistent with the approved MVP.
- [docs/Boardly_Implementation_Checklist.md](./Boardly_Implementation_Checklist.md)
- [docs/Boardly_Progress_Log.md](./Boardly_Progress_Log.md)
  - Updated with actual verification results and the current phase status.

### Files created for the environment and handoff
- [docs/BOARDLY_HANDOFF.md](./BOARDLY_HANDOFF.md)
- Local project environment: [.venv](../.venv)

### Still needs review
- The property flow still depends on a temporary demo owner header instead of real authentication.
- The backend remains in-memory and not persistent.
- The remaining lint warning is non-blocking but should be reviewed if the property flow is revisited.

## 5. Current phase

Current phase: MVP validation and property-flow cleanup.

This phase has actually started and is partially complete, based on verified frontend build and backend runtime checks. It is not yet a completed production implementation. The project still remains in a prototype/demo state with approved design constraints in place.

## 6. Approved MVP requirements

The following are the current approved default requirements for the first feature scope:
- Owner registration and login via email + password.
- Self-service owner registration and automatic owner-record association.
- Properties and rooms belong to their owning owner.
- Duplicate property names are allowed for the same owner for now.
- Property statuses start at `draft` and can move to `active`, `inactive`, and `archived`.
- Room statuses: `available`, `occupied`, `reserved`, `maintenance`.
- Room types: `single`, `shared`, `private-bath`, `studio`.
- Ownership enforcement: authenticated owner must only access their own properties and rooms.
- Database target: PostgreSQL with explicit schema design and constraints.
- Latitude and longitude are excluded from the MVP and should not be added to the schema, API contract, or validation unless explicitly re-approved later.
- A real authentication/session model is required before any production user data is trusted.

## 7. Remaining work

Priority order for the next assistant:
1. Confirm the backend project environment and dependency state before any new backend work.
2. Implement the real PostgreSQL-backed schema aligned to the approved design, without changing the approved MVP decisions.
3. Add real owner registration and email/password login with session handling.
4. Replace the demo `X-Owner-Id` ownership check with real authenticated-user enforcement.
5. Validate property and room API behavior with cross-owner access tests.
6. Connect the frontend to the real backend API and remove remaining demo assumptions.
7. Add comprehensive validation and error handling for 401, 403, 404, 409, and database failure states.
8. Test the full owner property and room flow end-to-end with approved acceptance criteria.
9. Prepare production readiness review for security, privacy, backups, and deployment configuration.

## 8. Security restrictions

The following rules remain in effect:
- Never access, print, or expose `.env` files or secret values.
- Never read or reveal passwords, API keys, database credentials, tokens, private keys, or other secrets.
- Do not connect to a real database or external service without explicit approval.
- Do not silently change approved security, privacy, or architectural decisions.
- Do not treat demo UI state as production authorization or secure persistence.
- Do not claim production readiness without verification.

## 9. Next action

The next AI assistant should begin with this single task:

Implement the next backend milestone only: replace the in-memory property/room demo data flow with the approved PostgreSQL-backed schema and user ownership model, while keeping the MVP scope and the no-latitude/no-longitude decision intact.

Before doing that, the assistant should confirm the exact database and auth approval status in the current session and avoid touching security-sensitive areas unless explicitly approved.

## 10. Verification rules

Use these status markers and never mark work complete without evidence.

VERIFIED:
- Commands or checks that actually ran and passed.

NOT VERIFIED:
- Anything that was planned, discussed, or assumed but not executed.

PENDING:
- Work that is known and expected, but not yet completed.

BLOCKED:
- Tasks prevented by missing environment, missing approval, missing design decision, or unconfigured infrastructure.

Examples from the current repository:
- `npm run build` -> VERIFIED PASS
- `python -m compileall Backend/app` -> VERIFIED PASS
- FastAPI `/` and `/health` on port 61870 -> VERIFIED PASS
- Real PostgreSQL persistence -> NOT VERIFIED / BLOCKED
- Real session-based auth -> NOT VERIFIED / PENDING
- Production deployment readiness -> NOT VERIFIED / PENDING

## Final note

This handoff reflects the repository as it currently exists and the verified checks that were actually run. It intentionally avoids claiming completed production work that has not been implemented or tested.
