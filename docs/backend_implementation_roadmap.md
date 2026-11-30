# HealthNav Backend Implementation Roadmap

## Milestone 6.2 — Backend Foundation, Authentication & Authorization

Status: **Implementation complete. SQLite regression tests are configured separately from MySQL. The configured `healthnav_backend` database has the current migrations applied; the separate legacy `healthnav` database's migration issue remains untouched.**

Completed:

- Django/DRF backend foundation
- Custom email-based `User` model and user manager
- `UserRole` with patient, doctor, and platform-admin role choices
- Initial `Hospital` and `HospitalAdminMembership` foundation models
- Patient registration, login, refresh, logout, and current-user APIs
- JWT access/refresh configuration with refresh rotation and blacklist
- Centralized DRF permissions and API error handling
- Pagination infrastructure
- Health-check endpoint
- Django Admin configuration
- Initial migrations
- Automated model, role, membership, authentication, and API tests
- MySQL-compatible active-record uniqueness using nullable generated key columns and unconditional unique constraints
- Windows setup and environment documentation

Database status:

- The previously inspected legacy `healthnav` database contained `auth_user`, Django admin log, and `hospital_management_*` data, with an inconsistent migration history. It was not altered; any recovery remains a separate, backup-first task.
- The configured `healthnav_backend` database is separate from that legacy database and is used for current backend development.
- SQLite regression tests and fresh migration checks use the explicitly separate `config.settings_test` configuration.

Not included in Milestone 6.2:

- Hospital registration, verification, and profile management
- Hospital verification workflow
- Doctor profiles and affiliations
- Departments, facilities, services, or diagnostic tests
- Frontend API integration
- Appointments, payments, medical records, or reviews

## Milestone 6.3 — Hospital Registration, Verification, and Hospital Profile Management

Status: **Implementation complete and verified.**

Implemented:

- Authenticated hospital registration at `POST /api/v1/hospitals/registration/`.
- Applicant-scoped application status at `GET /api/v1/hospitals/my-application/`.
- Membership-scoped profile read/update at `GET` and `PATCH /api/v1/hospitals/<hospital_id>/profile/`.
- Platform Admin application listing/details, approval, rejection, suspension, and reinstatement under `/api/v1/platform/hospitals/`.
- Public hospital list/detail endpoints that return approved hospitals only.
- Transactional status transitions with row locking and a persistent status-event history.
- Additive hospital profile and status-history migration: `hospitals.0003_hospital_address_hospital_available_24_hours_and_more`.
- Endpoint workflow tests covering registration, access isolation, profile validation, status transitions, and public visibility.

Verification:

- `python manage.py check` — passed.
- `python manage.py makemigrations --check --dry-run` — passed; no model changes pending.
- SQLite regression suite — all 44 tests passed.
- MySQL migration status — all hospital migrations applied.
- MySQL transactional API smoke test — registration, profile update, approval, suspension, public visibility, and reinstatement passed; temporary writes were rolled back.

Database safety:

- A verified full SQL backup was made before applying the migration to `healthnav_backend`.
- The migration applied successfully. The existing two user records remain; after the rollback-only smoke test, hospital, membership, and status-event counts remain zero.
- The legacy `healthnav` database was not accessed for changes.

Not included:

- Frontend integration, uploads/verification documents, and doctor or hospital-submodule management.
- Appointments, payments, patient records, or reviews.

## Milestones 6.4–6.6 — Directory, Pricing, and Doctor APIs

Status: **Implementation complete and verified.**

### Implemented models

- Hospital directory: `Department`, `Facility`, `HospitalService`, `DiagnosticTest`.
- Doctor domain: `DoctorProfile`, `DoctorHospitalAffiliation`, `DoctorVerificationEvent`, and `DoctorAffiliationEvent`.
- Added generated-key and normalized-name uniqueness constraints; Decimal/check constraints protect prices and fees.

### Implemented workflows

- Hospital admins with active membership and Platform Admins manage records only for approved hospitals. Public directory routes expose active data only for approved hospitals. DELETE deactivates rather than destroys.
- Services and diagnostics use live database-backed, paginated price comparison endpoints.
- New doctor registration grants only doctor role and creates a pending profile; profile verification is separate and Platform Admin controlled.
- Doctors manage their own whitelisted profile fields and affiliation requests. Hospitals review their own requests; decisions are transactional and audited. Public doctor data requires verified profile, approved affiliation and approved hospital.
- Frontend files were not changed.

### Verification and migration status

- Full SQLite regression suite (`python manage.py test apps.accounts.tests apps.hospitals.tests apps.doctors.tests --settings=config.settings_test --parallel 1`): 62 passed.
- Additional full MySQL-backed regression suite (`python manage.py test apps --parallel 1`): 62 passed; Django created and removed its test database.
- Directory API tests: 9 passed. Doctor API tests: 9 passed as part of the full suite.
- Django system checks passed; `makemigrations --check --dry-run` reported no changes; `migrate --plan` reported no pending migrations.
- Applied only the additive `hospitals.0004_department_diagnostictest_facility_hospitalservice_and_more` and `doctors.0001_initial` migrations to `healthnav_backend`.
- A full `mysqldump` backup was verified before migration. The existing two users remain; hospital, membership, doctor-profile, and affiliation counts remain zero.
- The legacy `healthnav` database was not changed.

### Remaining

- Frontend/API integration remains future scope.

## Milestone 6.7 — Backend Stabilization & Integration Readiness Audit

Status: **Audit and confirmed fixes complete; frontend integration remains future work.**

### Confirmed fixes

- Patient signup now persists the user and patient role in one transaction and returns a validation error rather than a 500 if a concurrent duplicate-email insert wins the race.
- Phone validation now requires a valid formatted value containing 7–15 digits; previous character-only patterns accepted punctuation-only strings.
- Hospital application validation now rejects whitespace-only hospital names, cities, and states.
- A Platform Admin who is also an active administrator of the hospital cannot review or transition that same hospital's status.
- Platform hospital list/detail serialization prefetches applicant memberships, removing per-hospital applicant-email queries.
- The health endpoint logs database failures while returning only a generic unhealthy status.
- Settings no longer fall back to a known development signing key or default to debug mode; production refresh/CSRF cookies default to Secure.

### Audit and verification

- Resolved the API URL tree and methods: no duplicate API route patterns found.
- Confirmed `config.settings_test` uses SQLite at `backend/test.sqlite3`.
- Confirmed configured MySQL database is `healthnav_backend`, server is MySQL 8.4.13, all 37 recorded migration rows are applied, and `migrate --plan` has no operations.
- Pre-audit live counts: 2 users, 0 hospitals, 0 hospital-admin memberships, 0 doctor profiles, 0 doctor affiliations. No production data was modified; no migrations or database cleanup were run.
- `python manage.py check` — passed with no issues.
- `python manage.py makemigrations --check --dry-run` — passed; no model changes pending.
- `python manage.py test apps --settings=config.settings_test --parallel 1` — all 66 tests passed in 1,114.666 seconds; Django reported no system-check issues and destroyed its temporary SQLite test database.
- MySQL migration status and plan were inspected read-only: all 37 migrations are applied and no migration operations are pending. No migration was executed during this audit.
- Transactional MySQL API smoke tests passed for authentication, hospital approval/public visibility, department/facility/service/diagnostic management and pricing, comparisons, doctor verification and affiliation, authorization denial, suspension, and reinstatement. The smoke-test transaction was rolled back.
- Post-smoke MySQL counts remained 2 users, 1 active user-role record, and 0 hospitals, hospital-admin memberships, departments, facilities, services, diagnostic tests, doctor profiles, or affiliations. No existing records were changed; no backup was needed because no schema or migration-history change was made.

### Integration contract and remaining gaps

- Added [api_reference.md](./api_reference.md), with route/method/permission inventory, request/response shapes, errors, setup commands, limitations, and mappings from current React pages to APIs.
- Updated the backend architecture and README to point to the current contract and corrected stale route claims.
- Updated the database design document to clearly label its older proposed schema as historical and point to current models/migrations.
- The frontend was not modified. It currently uses demo data and its Axios interceptors are placeholders.
- Milestone 7.1 implements login stabilization, same-origin refresh-cookie restoration, password reset request/confirmation, and the hospital registration login gate. Password reset and authentication remain subject to browser verification. Dashboard aggregates, email verification, global department search, hospital-admin doctor-profile CRUD, and doctor portal UI remain for later milestones.
