# HealthNav — Backend Architecture Blueprint

**Milestone:** 6.1 architecture baseline, updated through 6.7  
**Status:** Milestones 6.2–6.6 implementation and the Milestone 6.7 stabilization audit are recorded below; frontend integration remains future work.  
**Technology:** Python, Django, Django REST Framework, MySQL, JWT, React + Vite, Axios, Leaflet + OpenStreetMap.  
**Deployment constraints:** Single Django application and relational database; no Docker, microservices, GraphQL, or appointment/payment infrastructure.

## Implementation status

Milestones 6.2–6.6 implemented:

- Custom email login user and role grants
- Hospital and Hospital Admin membership foundation
- JWT authentication with refresh rotation/blacklist and HttpOnly refresh-cookie support
- Centralized role/membership permissions and API error infrastructure
- Initial migrations and MySQL-oriented configuration
- Hospital registration, profile, verification and public visibility APIs
- Hospital departments, facilities, services and diagnostic pricing/comparison APIs
- Doctor registration, profile, verification, affiliation and public directory APIs
- Professional credential verification now separates account creation from credential submission, supports multiple healthcare categories, adds private reviewer-only documents, and keeps credential status independent from hospital affiliation

Milestone 6.7 audit fixes and current operational verification are recorded in the roadmap. The complete live endpoint/method/permission/request/response inventory and page mapping is maintained in [api_reference.md](./api_reference.md).

The SQLite test configuration is test-only. Current React pages are progressively connected to the APIs; professional verification is integrated in the doctor and Platform Admin portals.

The legacy `healthnav` database has an inconsistent, pre-existing migration history and must not be used by the current backend. Current development uses the separate `healthnav_backend` database; see [mysql_migration_recovery.md](./mysql_migration_recovery.md) before any operation targeting the legacy database.

This document is based on the current React routes, page forms, Hospital Admin management modules, Platform Admin workflow, demo data, and the existing architecture, database, project, and design-system documents. It supersedes earlier conflicting backend proposals where noted below.

## 1. Decisions and current implementation boundary

### 1.1 Product decisions

- **Public discovery is anonymous.** A visitor can search and view approved public listings without registering. Patient registration is optional and is for account features that may be added later; it does not gate browsing.
- **Accounts may have multiple roles**, represented by role grants and hospital-scoped memberships rather than one mutable role column. A doctor can self-register only by creating a new account through the doctor-registration endpoint; that flow grants only the doctor role and creates a `not_submitted` profile. Credential submission and review are a separate process. Existing accounts cannot self-grant the doctor role, and no public flow can grant Platform Admin.
- **Hospital Admin access is tenant-scoped.** Every hospital-management request resolves the hospital from the authenticated user's active membership, never from an untrusted client-supplied `hospital_id`. The MVP may limit a user to one hospital-admin membership; the schema should not prevent later assignments to multiple hospitals.
- **A Hospital Admin cannot approve, reject, suspend, or reinstate their own hospital.** Only a Platform Admin can change platform verification status.
- **Doctor profiles and hospital affiliations are distinct.** A doctor may have one profile and multiple separately approved hospital affiliations. The first release may expose a single primary affiliation in the current UI.
- **Hospital status is the source of truth:** `pending`, `approved`, `rejected`, or `suspended`. A separate boolean must not contradict verification status. Only `approved` hospitals are publicly discoverable; suspended and rejected hospitals are not.
- **Fees and prices are sample directory information**, not bookings, quotes, invoices, or payment transactions.
- **Reviews and ratings are not in the current MVP.** No current page or demo model supports them; keep them out of initial schema and endpoints unless separately approved.
- **No patient medical records, appointments, payments, billing, live bed counts, or real-time availability are in scope.**

### 1.2 What exists in the frontend now

The current frontend is a demo application. Data modules use separate browser `localStorage` keys and custom update events; this is useful for UI demonstrations but is not a backend contract or a shared database.

- Public routes: `/`, `/search`, `/hospitals/:id`, `/doctors`, `/doctors/:id`, `/departments`.
- Auth routes: `/login`, `/register`, `/register/doctor`, and `/register/hospital`. Patient and doctor registration use live APIs; hospital registration requires an authenticated user.
- Hospital Admin routes: `/hospital/dashboard`, `/hospital/profile`, `/hospital/doctors`, `/hospital/departments`, `/hospital/facilities`, `/hospital/services`, `/hospital/doctor-requests`, `/hospital/diagnostics`. `/hospital/requests` is a redirect alias. `/hospital/fees` is currently a placeholder.
- Platform Admin routes: `/platform/dashboard`, `/platform/hospitals`, `/platform/hospital-approvals`, and `/platform/professional-verifications`. `/admin/dashboard` and `/admin/hospitals` redirect to these. `/admin/users` is currently a placeholder.
- Doctor portal routes include dashboard, professional verification, profile, and hospital affiliations. Credential status is separate from each hospital's affiliation decision.
- Existing public hospital/doctor demo data is separate from Hospital Admin demo data and Platform Admin demo data. The demo datasets include overlapping fictional people/hospitals with different IDs and, in places, different values. Do not import them as if they were already normalized, authoritative production records.
- Hospital Admin modules currently store doctor, department, facility, service, diagnostic, doctor-request, and hospital-profile data independently in browser storage. Some records refer to one another by demo IDs; backend records must use database foreign keys and enforce same-hospital ownership.
- Public hospital details currently show departments, facilities, general services, contact information, and a demo location illustration. The current public detail page does not yet expose all services, diagnostic prices, doctor affiliations, map markers, or images from an API.
- Doctor registration requests are a Hospital Admin review workflow backed by fictional records. The current frontend does not contain a public doctor-join submission route.
- The homepage featured cards now use the same public demo hospital records as the detail route, but the rest of the public and admin demo stores remain intentionally separate.

### 1.3 Known UI/API integration gaps

The backend should support the intended system without pretending these UI paths already exist:

1. `/hospital/fees` remains a placeholder. The current doctor form has a consultation-fee field and `/hospital/services` has consultation/service prices; the integration must present a single canonical fee source (see §3.5).
2. The doctor registration and professional verification forms now use the live backend workflow. Hospital affiliation remains a separate doctor-initiated request.
3. There is no account-role or route guard in the current frontend. Backend authorization is mandatory; hiding a menu item is not access control.
4. The Platform Admin UI manages fictional local records. The backend must not silently mix them with public demo hospitals or treat their current approval status as a real verification decision.
5. The current map is an illustration, not a Leaflet map. Store optional coordinates now; implement actual map interaction in the frontend integration milestone.
6. `/admin/users` is a placeholder and there is no Platform Admin user-management API yet.

## 2. System and Django project shape

Use one Django project with focused domain apps. Keep business rules in services/domain functions called by DRF views; avoid putting multi-record workflows in serializers or signals.

```text
backend/
├── manage.py
├── requirements.txt
├── .env.example
├── config/
│   ├── settings.py
│   ├── urls.py
│   ├── wsgi.py
│   └── asgi.py
├── common/
│   ├── models.py              # TimestampedModel, shared abstract fields
│   ├── permissions.py         # global-role and hospital-membership permissions
│   ├── pagination.py
│   ├── exceptions.py
│   └── validators.py
├── apps/
│   ├── accounts/              # custom user, role grants, hospital memberships, auth
│   ├── hospitals/             # hospital profile, registration and status history, images
│   ├── directory/             # departments, facilities, services, diagnostic tests
│   ├── doctors/               # doctor profiles, affiliations, doctor requests
│   └── dashboard/             # read-only, scoped aggregate endpoints
├── media/                     # local development uploads; not committed
└── static/
```

`directory` is separated from `hospitals` to keep hospital registration/status logic distinct from its many managed listings. If the team prefers fewer Django apps, `directory` can be placed inside `hospitals` without changing the model/API boundaries. Do not split this single-project MVP into services.

### 2.1 Stack and configuration

- Django + DRF; Django ORM and MySQL/InnoDB.
- `djangorestframework-simplejwt` for JWT issuance, refresh rotation, and blacklist support; `django-filter` for query filters; `django-cors-headers` for the separately hosted Vite app.
- Pillow for validating and processing uploaded images. Store media files on local disk during development and use a replaceable private/object-storage backend for deployment; MySQL stores paths and metadata, not image bytes.
- Leaflet + OpenStreetMap remain frontend map technology. The API returns coordinates and filtered hospital results; it does not serve map tiles.
- Environment variables hold `SECRET_KEY`, `DEBUG`, DB credentials, allowed hosts, CORS origins, email settings, token/cookie settings, and upload limits. Never commit secrets or production personal data.
- Configure timezone-aware timestamps, UTF-8/`utf8mb4`, strict SQL mode, HTTPS in production, secure cookies, and `AUTH_USER_MODEL` before the first migration.

## 3. Domain model

Use `BigAutoField` primary keys initially, timestamps (`created_at`, `updated_at`) for mutable entities, explicit status enums, foreign keys, and database constraints wherever MySQL can enforce them. Serializers and transactional services must enforce cross-row rules that a simple `CHECK` cannot express.

### 3.1 Accounts and authorization

**User**

- `id`, normalized unique `email`, `password` hash, `full_name`, optional `phone`, `is_active`, `email_verified_at`, `last_login`, timestamps.
- Use `AbstractBaseUser` + `PermissionsMixin` and an email-based manager. Keep `is_staff`/`is_superuser` for Django administration; do not treat them as substitutes for application roles.
- Store no plaintext password, refresh token, medical history, or unnecessary personal data.

**UserRole**

- `user_id`, `role` (`patient`, `doctor`, `platform_admin`), `granted_by_id`, `granted_at`, optional `revoked_at`; unique `(user, role)`.
- `patient` is optional account functionality; anonymous access does not require a Patient row. Assign `doctor` only when a doctor profile/account is established. Provision `platform_admin` through trusted staff/bootstrap processes, not public registration.

**HospitalAdminMembership**

- `user_id`, `hospital_id`, membership `status` (`invited`, `active`, `revoked`), `granted_by_id`, timestamps; unique active membership per user/hospital.
- All hospital-admin endpoints derive the permitted hospital IDs from active membership. Membership changes are platform-controlled; clients cannot write membership or role fields through profile endpoints.
- A database check or service rule prevents active membership to an unapproved/suspended hospital from performing management operations.

**DoctorProfile** (see §3.4) is linked one-to-one to a User when an account exists; an admin-created demo/listing profile may initially have no login account.

### 3.2 Hospital registration and public profile

**Hospital**

- Identity: `id`, `name`, `hospital_type`, unique `registration_number` where supplied, `registration_type`, `established_year`.
- Public profile: `description`, `website`, `contact_email`, `contact_phone`, `address`, `city`, `state`, `pincode`, nullable `latitude`/`longitude`.
- Operational profile: optional `total_beds`, `emergency_available`, `available_24_hours`, nullable opening/closing times.
- Governance: `status` (`pending`, `approved`, `rejected`, `suspended`), nullable `rejection_reason`, `submitted_at`, `reviewed_at`, `reviewed_by_id`.
- Do not add a competing `active` boolean for verification. If a distinct administrative archive is needed later, model it separately and define public eligibility as `status=approved AND not archived`.

**HospitalStatusEvent**

- `hospital_id`, `previous_status`, `new_status`, `reason`, `actor_id`, `created_at`.
- Append one event for submission, approval, rejection, reopening for review, suspension, or reinstatement. This is the authoritative audit trail for status changes and replaces a mutable-only frontend status-history array.
- Reject/suspend transitions require a non-empty reason. Approve/reinstate records the responsible platform administrator and timestamp.

**HospitalDocument**

- `hospital_id`, `uploaded_by_id`, document type, private file path, original filename, content type, size, created timestamp, optional review metadata.
- Private by default. Never expose application documents in public hospital serializers or return a raw filesystem path. The current registration UI has no upload fields; add them only in a frontend milestone that explicitly supports uploads.

**HospitalImage**

- `hospital_id`, private/media path or public image URL, caption/alt text, `is_primary`, `display_order`, timestamps.
- Allow at most one primary image per hospital. Enforce by locking the hospital row and updating the primary image inside `transaction.atomic()`; a MySQL-compatible uniqueness strategy may be used if the chosen database version supports it.

### 3.3 Hospital-managed directory

Every model below has a required `hospital_id`. Uniqueness is scoped to a hospital, not global. “Inactive” records are retained for references/history but excluded from public listings.

**Department**

- `hospital_id`, `name`, `description`, optional icon key, `is_active`, timestamps.
- Unique `(hospital_id, normalized_name)`. A department icon is a UI key, not an uploaded executable asset.
- Doctor/department and service/department references must belong to the same hospital.

**Facility**

- `hospital_id`, `name`, `category`, `description`, `availability` (`available`, `unavailable`, `maintenance`), optional `operating_hours`, `location_or_wing`, optional icon key, timestamps.
- Unique `(hospital_id, normalized_name)`.
- Availability describes a declared facility listing, not real-time beds, capacity, ambulance location, or guaranteed clinical service.

**HospitalService**

- `hospital_id`, `name`, `category`, `service_type` (`consultation`, `diagnostic`, `other`), nullable `department_id`, nullable `doctor_profile_id`, `description`, optional `price` (`Decimal`, INR), optional `duration_minutes`, `is_active`, timestamps.
- Unique `(hospital_id, normalized_name)` for current UI behavior. Validate department and doctor affiliation belong to this hospital. A doctor-specific service may infer its department from the active affiliation.
- Prices are display information; there is no booking, payment, invoice, or price guarantee.

**DiagnosticTest**

- `hospital_id`, `name`, unique per-hospital `code`, `category`, optional `department_id`, `sample_type`, `preparation_instructions`, `turnaround_time` (human-readable estimate), non-negative `price` (`Decimal`, INR), `description`, `is_available`, timestamps.
- Validate the optional department belongs to the hospital; reject negative prices and duplicate normalized test codes. Return preparation text as informational content, not medical advice.

**Canonical service and fee rule**

The current frontend has consultation fees both on Hospital Admin doctor records and in Consultation & Services, while Diagnostics has a separate priced test catalogue. Do not create two writable sources for the same fee:

1. Use `HospitalService` consultation rows as the canonical consultation fee/service price records.
2. In the integration adapter, the doctor-management fee field reads/writes the doctor's consultation service record; `/hospital/services` manages the same record.
3. Keep specialized tests in `DiagnosticTest`. A service entry with `service_type=diagnostic` is either migrated to a `DiagnosticTest` (including a unique code and preparation/TAT defaults requiring admin review) or represented as a non-priced reference to one. Do not publish duplicate test/scan prices from both tables.
4. Defer the current `/hospital/fees` placeholder as a separate module until product scope is approved; it must not become another source of prices.

### 3.4 Doctors, affiliations, and requests

**DoctorProfile**

- Optional one-to-one `user_id`; `full_name`, `gender` (optional), `qualification`, `specialization`, `experience_years`, `biography`, optional profile image, optional public professional-registration identifier, `is_active`, timestamps.
- Keep personal contact email/phone private; expose them only to authorized staff or the profile owner, not public doctor detail responses by default.
- For the MVP, qualifications may be stored as validated text to match the current UI. Normalize multiple qualifications/specialties into child tables only if they need independent search/edit behavior.

**DoctorAffiliation**

- `doctor_profile_id`, `hospital_id`, required `department_id`, `status` (`pending`, `approved`, `rejected`, `inactive`), `is_primary`, `started_at`, optional `ended_at`, `approved_by_id`, timestamps.
- Unique active affiliation for `(doctor_profile, hospital)` and a transaction/service rule for at most one primary affiliation per doctor.
- Only an approved active affiliation at an approved active hospital appears in public hospital/doctor searches.
- Deactivating one affiliation must not delete the doctor or another hospital affiliation.

**DoctorRegistrationRequest**

- `hospital_id`, optional applicant `user_id`, submitted doctor data (name, email, phone, qualifications, specialty, requested department, experience, registration-number fingerprint/reference, biography, availability and optional document metadata), `status` (`pending`, `approved`, `rejected`), `submitted_at`, `reviewed_at`, `reviewed_by_id`, `rejection_reason`, nullable `created_doctor_profile_id` and `created_affiliation_id`.
- Preserve the application snapshot for audit, but restrict its sensitive fields to the applicant and authorized target-hospital/platform staff. Never make registration number, phone, email, or supporting documents public.
- A requested department must belong to the target hospital. Validate duplicate pending applications using normalized email and registration identifier; do not reveal whether a private identity record exists in unauthenticated responses.
- Rejected requests may be reconsidered through an explicit resubmission/reopen transition with a history event; do not silently overwrite prior reasons.

**Approval and duplicate prevention**

- Run approval in one `transaction.atomic()` block. Lock the request row (`select_for_update`), confirm it remains pending/reconsiderable, validate hospital and department, find or create the doctor profile according to verified email/registration identifier, create/reactivate the affiliation, mark the request approved, and set reviewer/timestamps and created-record links.
- Add database uniqueness for stable identifiers where legally/operationally appropriate. Use service-level normalized matching as a second check; names alone are not reliable identifiers.
- Repeated approve requests must be idempotent or return `409 already_reviewed`; they must not create duplicate doctors/affiliations.
- An administrator adding a doctor directly creates a doctor profile and approved affiliation in the same hospital, with no public account unless separately invited/verified.

### 3.5 Relationships and deletion policy

```text
User ──< UserRole
User ──< HospitalAdminMembership >── Hospital
User ──0..1 DoctorProfile
Hospital ──< HospitalImage
Hospital ──< HospitalStatusEvent
Hospital ──< Department / Facility / HospitalService / DiagnosticTest
DoctorProfile ──< DoctorAffiliation >── Hospital
Department ──< DoctorAffiliation
DoctorProfile ──< HospitalService (optional)
Department ──< HospitalService / DiagnosticTest (optional)
Hospital ──< DoctorRegistrationRequest
DoctorRegistrationRequest ──0..1 DoctorProfile and 0..1 DoctorAffiliation
```

- Avoid cascading deletes from a department to doctors, services, or diagnostics. If references exist, reject deletion with `409 resource_in_use`; let an administrator reassign records or deactivate the department. Historical status events and requests are retained.
- Hospital closure/deactivation is a platform workflow, not a cascade that erases audit records. Public queries immediately exclude non-approved/suspended hospitals and their listings.
- Prefer deactivation/soft removal for doctors, affiliations, services, facilities, and diagnostics with historical links. Hard deletion should be limited to unreferenced drafts and governed by a documented retention policy.
- All cross-hospital assignments are rejected, including a doctor from hospital A assigned to a service/department at hospital B without an approved B affiliation.

## 4. Authentication, registration, and access

### 4.1 Registration and login

- Patient signup creates an account and `patient` grant after password, email, and consent validation. Browsing remains anonymous.
- Hospital signup validates administrator credentials and hospital profile in one transaction, creates a pending Hospital, creates the administrator's active membership for that pending hospital, creates the account, and sends email verification. Membership can manage only that application/profile until platform review; it cannot change verification status or publish data.
- Platform-admin accounts are provisioned by a trusted command or invitation process; there is no public platform-admin signup.
- Doctor identity/profile and doctor role are created through a controlled doctor onboarding/invitation or approved registration request. Do not trust a submitted role name.
- Login uses email/password and Django's password hashers. Return a minimal user identity and role/membership summary, never serialized password data.

### 4.2 JWT lifecycle

- Short-lived access token (for example 5–15 minutes) and rotating refresh token (for example 1–7 days, configurable); choose actual lifetime based on deployment risk and usability.
- Recommended browser pattern: access token held in memory; refresh token in `HttpOnly`, `Secure`, `SameSite` cookie, with CSRF protection on cookie-authenticated refresh/logout endpoints. If the project instead chooses JavaScript storage for refresh tokens, explicitly document the XSS risk and do not store long-lived tokens in `localStorage`.
- Enable refresh rotation and blacklist old refresh tokens. Logout blacklists/revokes the current refresh token and clears its cookie; access tokens remain usable only until their short expiry unless a denylist/version check is added.
- Password reset uses single-use, time-limited, SHA-256-hashed tokens stored in `PasswordResetToken`, delivered through configured email; responses do not disclose whether an email is registered. Email verification remains a separate future capability.
- Deactivation, password reset, membership revocation, or privilege changes invalidate refresh sessions (token blacklist or `token_version` check) and take effect on protected requests.
- Use throttling for login, registration, reset, and public submission endpoints. Return generic credential errors and record security-relevant events without logging secrets.

### 4.3 Authorization enforcement

Use DRF authentication plus explicit permissions and filtered querysets. Every object lookup/update must be scoped, not just guarded by a page-level role.

| Capability | Anonymous/public | Patient account | Hospital Admin | Doctor | Platform Admin |
|---|---|---|---|---|---|
| Search/view public directory | Read approved, active records | Same | Same | Same | Same |
| Manage own hospital | No | No | Active membership's hospital only | No, unless separately assigned admin membership | Platform oversight, not tenant CRUD by default |
| Review hospital applications | No | No | No; never own hospital | No | Yes |
| Manage doctor requests | Submit only where request flow is enabled | Submit/track own request if authenticated | Target hospital only | Own request/profile | Oversight, limited sensitive access |
| Manage own doctor profile | No | No | Hospital-managed profile fields within affiliation | Own profile and permitted affiliation requests | Oversight |
| Manage accounts/roles | No | Own profile/password | No role/membership escalation | Own profile | Platform-level user/membership administration |
| Read private applicant documents/contact data | No | Own submission only | Target hospital only, if needed to review | Own submission | Authorized review only, audited |

Security rules:

- The backend, not React route guards, is authoritative. Return `401` when authentication is required, `403` for a known object outside the user's allowed scope, and `404` when avoiding object-existence disclosure is preferable.
- Hospital Admin list querysets always filter by active membership hospital. For nested resources, verify parent and child hospital IDs match. Never accept `hospital_id` as proof of tenant ownership.
- Hospital Admin serializers treat `status`, reviewer fields, memberships, role grants, and approval metadata as read-only.
- Hospital Admin can edit the application/profile but cannot self-approve or publish an unapproved hospital.
- Doctors may edit only their own allowed profile fields and submit affiliation requests; they cannot approve their own requests or edit hospital-owned fee/service data without an assigned hospital role.
- Platform Admin operations require explicit platform role, staff audit, and reason where destructive/suspension decisions are made.
- Use CSRF protection for cookie-authenticated mutation endpoints; restrict CORS to configured development/production origins, not `*` with credentials.

## 5. REST API contract

All JSON endpoints are versioned beneath `/api/v1/`. Use plural nouns, trailing slashes consistently, stable database IDs, ISO-8601 timestamps with timezone, and explicit serializers for public/admin representations.

### 5.1 Authentication

| Method and path | Access | Purpose |
|---|---|---|
| `POST /auth/register/patient/` | Anonymous, throttled | Optional patient signup |
| `POST /auth/register/hospital/` | Anonymous, throttled | Create pending hospital application + admin membership |
| `POST /auth/token/` | Anonymous, throttled | Login; issue access/refresh tokens |
| `POST /auth/token/refresh/` | Refresh cookie/token | Rotate refresh and issue access |
| `POST /auth/logout/` | Authenticated | Revoke refresh session and clear cookie |
| `GET /auth/me/` | Authenticated | Current user and authorized role/membership summary |
| `PATCH /auth/me/` | Authenticated | Whitelisted account profile fields only |
| `POST /auth/password-reset/` | Anonymous, throttled | Request reset; generic response |
| `POST /auth/password-reset/confirm/` | Single-use token | Set new password |
| `POST /auth/email-verification/` | Anonymous/authenticated, throttled | Verify or resend verification |

### 5.2 Public discovery

| Method and path | Purpose and query parameters |
|---|---|
| `GET /hospitals/` | Approved/active hospitals; `q`, `city`, `state`, `pincode`, `department`, `facility`, `service`, `min_fee`, `max_fee`, `hospital_type`, `ordering`, `page`. Return public fields only. |
| `GET /hospitals/{id}/` | Public hospital detail plus approved public child summaries |
| `GET /hospitals/{id}/departments/` | Active departments and approved-affiliation doctor counts |
| `GET /hospitals/{id}/facilities/` | Declared available facilities; no live-capacity claims |
| `GET /hospitals/{id}/services/` | Active public service/consultation rows and display prices |
| `GET /hospitals/{id}/diagnostics/` | Available diagnostic tests and display prices |
| `GET /hospitals/{id}/doctors/` | Doctors with an approved active affiliation to this hospital |
| `GET /hospitals/{id}/images/` | Public gallery images only |
| `GET /doctors/` | `q`, `specialization`, `department`, `hospital`, `city`, `ordering`, `page`; only doctors with public eligible affiliations |
| `GET /doctors/{id}/` | Public profile and eligible affiliations/fee summaries |
| `GET /departments/` | Public department directory/search (aggregate from approved hospitals); `q`, `hospital`, `city`, `page` |

The current UI uses search parameters `q`, `city`, repeatable `department`, `facility`, and `type`; preserve these parameter names during the initial API integration. Department slugs may be accepted in the URL but should resolve against canonical department records/normalized names. Return an empty page, not an error, for valid searches with no matches.

For map discovery, optionally support `bbox=min_lon,min_lat,max_lon,max_lat` with coordinate validation and a result cap. Store nullable coordinates and index appropriate numeric columns; do not require spatial extensions for the first MySQL deployment.

### 5.3 Hospital Admin

Use `/hospital-admin/` routes. An endpoint named `me` resolves to the current active membership's hospital; child CRUD paths may use resource IDs but must remain scoped.

| Resource | Endpoints |
|---|---|
| Dashboard | `GET /hospital-admin/dashboard/` — counts and recent activity derived from this hospital's rows |
| Profile/images | `GET/PATCH /hospital-admin/hospital/`; `GET/POST /hospital-admin/hospital/images/`; `PATCH/DELETE /hospital-admin/hospital/images/{id}/` |
| Departments | `GET/POST /hospital-admin/departments/`; `GET/PATCH/DELETE /hospital-admin/departments/{id}/` |
| Facilities | `GET/POST /hospital-admin/facilities/`; `GET/PATCH/DELETE /hospital-admin/facilities/{id}/` |
| Services/prices | `GET/POST /hospital-admin/services/`; `GET/PATCH/DELETE /hospital-admin/services/{id}/` |
| Diagnostic tests | `GET/POST /hospital-admin/diagnostics/`; `GET/PATCH/DELETE /hospital-admin/diagnostics/{id}/` |
| Doctors | `GET/POST /hospital-admin/doctors/`; `GET/PATCH/DELETE /hospital-admin/doctors/{id}/` |
| Doctor requests | `GET /hospital-admin/doctor-requests/`; `GET /hospital-admin/doctor-requests/{id}/`; `POST .../{id}/approve/`; `POST .../{id}/reject/` |
| Fees | No separate writable endpoint in initial MVP; consultation/service price is managed through the canonical service record. Keep `/hospital/fees` unimplemented until agreed. |

Status toggles may use `PATCH` with an allowed boolean/status field or explicit `activate`/`deactivate` action endpoints. For audit-sensitive transitions, prefer explicit actions that record actor/time/reason.

### 5.4 Doctor

| Method and path | Purpose |
|---|---|
| `POST /api/v1/auth/register/doctor/` | Public registration; creates doctor account/profile pending verification |
| `GET/PATCH /api/v1/doctors/me/` | Authenticated doctor reads/updates allowed profile fields |
| `GET /api/v1/doctors/me/status/` | Own verification state |
| `GET/POST /api/v1/doctors/affiliations/` | List own affiliations or request one |
| `GET /api/v1/doctors/affiliations/{id}/` | Own affiliation details |
| `POST /api/v1/doctors/affiliations/{id}/cancel/` | Cancel own pending request |
| `GET /api/v1/public/doctors/` | Public verified doctors and approved active affiliations |
| `GET /api/v1/public/doctors/{id}/` | Public-safe profile and eligible affiliations |

The public hospital-specific join form route is not present in the current frontend. The backend endpoint is available, but integration must not expose private request data publicly.

### 5.7 Implemented Hospital Directory and Doctor APIs

| Resource | Current API contract |
|---|---|
| Departments | Hospital-scoped CRUD at `/api/v1/hospitals/{hospital_id}/departments/`; public active departments at `/api/v1/public/hospitals/{hospital_id}/departments/` |
| Facilities | Hospital-scoped CRUD at `/api/v1/hospitals/{hospital_id}/facilities/`; public available facilities under `/api/v1/public/hospitals/{hospital_id}/facilities/` |
| Services | Hospital-scoped CRUD at `/api/v1/hospitals/{hospital_id}/services/`; public active/available entries under `/api/v1/public/hospitals/{hospital_id}/services/` |
| Diagnostics | Hospital-scoped CRUD at `/api/v1/hospitals/{hospital_id}/diagnostics/`; public active/available tests under `/api/v1/public/hospitals/{hospital_id}/diagnostics/` |
| Price comparisons | Live, paginated public queries at `/api/v1/public/compare/services/` and `/api/v1/public/compare/diagnostics/`; filters include name, category, city, hospital, min/max price, and price order |
| Hospital doctor requests | `/api/v1/hospitals/{hospital_id}/doctor-requests/`; active hospital members can approve/reject pending requests for their approved hospital |
| Hospital doctors | `/api/v1/hospitals/{hospital_id}/doctors/`; returns only verified doctors with approved active affiliations |
| Platform doctor verification | `/api/v1/platform/doctors/registrations/`; Platform Admin only, decisions are audited and rejection requires a reason |

Management endpoints are tenant-scoped and require an active membership or Platform Admin role for an approved hospital. Public resources require approved hospital status and active listing state. Deletes are safe soft deactivations. Doctor public responses exclude email, phone, license number and account credentials.

### 5.5 Platform Admin

| Method and path | Purpose |
|---|---|
| `GET /platform-admin/dashboard/` | Platform counts and recent hospital status activity |
| `GET /platform-admin/hospitals/` | Search/filter/sort all hospitals |
| `GET /platform-admin/hospitals/{id}/` | Full application details, including privileged fields |
| `POST /platform-admin/hospitals/{id}/approve/` | Confirm approval, actor and timestamp |
| `POST /platform-admin/hospitals/{id}/reject/` | Require rejection reason |
| `POST /platform-admin/hospitals/{id}/reopen/` | Move rejected application back to pending with history |
| `POST /platform-admin/hospitals/{id}/suspend/` | Suspend approved hospital; require reason |
| `POST /platform-admin/hospitals/{id}/reinstate/` | Reinstate suspended hospital to approved with history |
| `GET /platform-admin/users/` | Search/inspect accounts with limited personal fields |
| `GET/PATCH /platform-admin/users/{id}/` | Manage allowed account activation/role/membership state; record audit |

Hospital approval endpoints must reject invalid transitions (e.g. approving an already approved hospital without a deliberate reinstate/reopen path) with a stable conflict response. The Platform Admin React UI's current status filters and search parameters (`search`, `status`, `type`) should continue to work.

### 5.6 Response and error conventions

Paginated list:

```json
{
  "count": 24,
  "next": "https://api.example.test/api/v1/hospitals/?page=2",
  "previous": null,
  "results": []
}
```

Consistent error:

```json
{
  "success": false,
  "error": {
    "code": "validation_error",
    "message": "Review the submitted fields.",
    "details": {
      "rejection_reason": ["A reason is required."]
    }
  }
}
```

Use `400` for invalid fields, `401` for missing/invalid authentication, `403` for insufficient permission, `404` for inaccessible/missing resource where non-disclosure is desired, `409` for duplicate or invalid state transition/resource-in-use, `413` for file size limits, `429` for throttling, and `500` only for unexpected server errors. Never return stack traces, SQL details, or success-shaped fallback data to the client.

Use one page-number pagination policy, default/max page sizes (for example 20/100), stable ordering with a unique tie-breaker, and explicit allow-listed filter/order fields. Avoid unbounded list/detail nesting.

## 6. Business workflows and invariants

### 6.1 Hospital onboarding and verification

1. Validate account/hospital fields; normalize email and registration identifiers.
2. In one transaction create user, `hospital_admin` membership, pending hospital, and initial status event. Send verification email after commit.
3. Until approved, that admin may maintain permitted application/profile fields and view the review state; no public endpoint returns the hospital.
4. Platform Admin reviews the application. Approval/rejection locks the hospital row, validates the transition, records reviewer/time, and appends a status event. Rejection requires a reason.
5. Suspension/reinstatement is separate from first-time rejection. Suspending immediately removes all its listings from public querysets without deleting records. Require a reason and record history.
6. Hospital Admin serializers never accept platform status fields, even if a client manually sends them.

### 6.2 Hospital resource CRUD

- Every create uses the authenticated membership hospital; ignore/reject a conflicting submitted `hospital_id`.
- On update, verify referenced department, doctor, facility, service, diagnostic, image, and affiliation belong to the same hospital.
- Department deletion is blocked with `409` while doctor/service/diagnostic references remain. Offer reassign/deactivate guidance; do not cascade-delete dependent resources.
- Duplicate department/facility/service/test identifiers are checked case-insensitively after normalization and protected by database constraints where possible.
- Prices use fixed-precision Decimal values, non-negative checks, and explicit `INR` currency. Do not use floating-point values in models or API contracts.
- Availability and `is_active` affect public discovery only according to documented rules; never present demo flags as live operational monitoring.

### 6.3 Doctor registration and affiliations

- Store submitted form data as an immutable application snapshot and protect contact/registration details.
- A hospital admin sees only requests for the active member hospital; platform staff has explicitly audited oversight.
- Reject requires a reason. Reopening/reconsidering is a state transition recorded as a new event, not erasure of the earlier decision.
- Approval is transactional, row-locked, deduplicated, and creates/activates exactly one profile-affiliation relationship. Return the resulting doctor and affiliation IDs so the frontend can update its list without guessing.
- An approved doctor is not automatically public if their affiliation is inactive, the hospital is unapproved/suspended, or the doctor profile is inactive.

### 6.4 Dashboard statistics

- Compute statistics from scoped database querysets, not hardcoded counters or separately stored counters in MVP.
- Hospital Admin dashboard scope: own hospital only; include doctors, active doctors, departments, facilities, pending requests, and recent activity.
- Platform Admin dashboard: hospital counts by `pending/approved/rejected/suspended`, and doctor counts under a named definition. To match the current Platform Admin demo, “doctors across registered hospitals” means the sum of listed doctors across all hospital records; expose an explicit alternative approved/active count if needed.
- Add caching only after measured performance need; invalidate on writes if introduced.

## 7. Data safety, privacy, and operations

- Hash passwords with Django's configured password hasher. Use HTTPS in production, secure/HttpOnly/SameSite cookies, CSRF safeguards, restrictive CORS, and security headers.
- Validate all request bodies with DRF serializers; use ORM parameterization, database constraints, upload MIME/size/dimension checks, and a safe extension allow-list.
- Public serializers must explicitly allow-list fields. Never expose admin emails/phones, doctor private contact info, applicant registration numbers/documents, pending/rejected applications, internal IDs/tokens, or audit details publicly.
- Protect document URLs with permission-checked downloads or short-lived signed URLs. Do not make a private document public by storing its name/link in a JSON response.
- Avoid logging passwords, tokens, reset/verification links, document contents, or unnecessary personal health information. No patient health data belongs in this MVP.
- Record who changed hospital status, membership, user access, and doctor request outcomes; do not rely solely on generic timestamps.
- MySQL backups and restore procedures must be decided before production data. Apply migrations with backups and use controlled data migrations for demo normalization.
- Public search/indexing: indexes on hospital status/type/city/state, foreign keys, per-hospital normalized unique names/codes, doctor specialty/name, and request status/date. Use bounded pagination and inspect query plans before adding full-text/fuzzy search.
- Protect public endpoints with sensible throttling and input caps; validate coordinates, sort names, and filter values.
- Do not add database tables for appointments, payments, prescriptions, patients' clinical records, reviews, or live bed telemetry in this milestone.

## 8. Frontend integration contract

### 8.1 React route-to-API mapping

| Current route | Backend data/workflow |
|---|---|
| `/` | Optional public featured hospital/department endpoints; anonymous |
| `/search` | `GET /hospitals/`; translate UI `q` to API `search`; department/facility filters require client-side aggregation |
| `/hospitals/:id` | `GET /hospitals/{id}/` plus public child collections |
| `/doctors`, `/doctors/:id` | `GET /public/doctors/`, `GET /public/doctors/{id}/` |
| `/departments` | Aggregate public hospital department collections; no global endpoint exists |
| `/login`, `/register` | `POST /auth/token/`, `POST /auth/register/patient/`; no password-reset or email-verification endpoints exist |
| `/register/hospital` | Authenticate first, then `POST /hospitals/registration/`; current form's administrator fields must map to the signed-in user and not be forwarded |
| `/hospital/dashboard` | Aggregate `/auth/me/`, profile, directory, and request lists; no dashboard summary/activity endpoint exists |
| `/hospital/profile` | `/auth/me/` memberships and GET/PATCH `/hospitals/{id}/profile/`; no image endpoint exists |
| `/hospital/doctors` | GET `/hospitals/{id}/doctors/`; doctors self-register/request affiliation, no hospital-side doctor-profile CRUD |
| `/hospital/departments`, `/facilities`, `/services`, `/diagnostics` | Corresponding scoped CRUD endpoints |
| `/hospital/doctor-requests` | Hospital-scoped request list/detail/approve/reject |
| `/hospital/fees` | Still a placeholder; doctor-level fees and hospital-specific `HospitalService` prices exist, but no separate fee endpoint |
| `/platform/dashboard`, `/platform/hospitals`, `/platform/hospital-approvals` | Aggregate platform hospital list/status history; no dashboard summary endpoint |
| Platform doctor verification | `/platform/professional-verifications` reviews applications, records decisions, and downloads private documents through authorized API routes |
| Doctor portal verification | `/doctor/verification` submits professional credentials/documents and displays status and review history |
| `/admin/dashboard`, `/admin/hospitals` | Existing frontend redirects remain client compatibility aliases |
| `/admin/users` | Placeholder; no Platform Admin user-management endpoint exists |

### 8.2 Data transition

- Create an Axios instance with `VITE_API_BASE_URL`, normalized API path joining, request/response error handling, token refresh single-flight behavior, and cancellation on route changes. Keep auth/session state in a provider; never put API calls in presentational shared UI components.
- Replace one localStorage-backed domain at a time with API service modules and loading/error/empty states. Keep an explicit demo adapter only if a deliberate offline-demo mode is required; do not silently mix localStorage results with API records.
- Demo browser storage remains isolated from backend production records. Use explicit development-only seed commands/fixtures with clearly fictional `.example` contact addresses; do not import localStorage automatically.
- Convert string demo IDs to API IDs through fetched records/foreign keys. Never assume IDs like `admin-demo-doctor-*` or `platform-demo-*` exist in the database.
- Translate booleans/statuses consistently (`active` versus `is_active`, `available` versus `availability`, hospital `status`) in one service/serializer boundary rather than throughout page components.
- Replace success messages that currently say changes were saved in the browser with server-confirmed messages only after API responses succeed.
- Upload images/documents as multipart form-data; do not send object URLs or browser preview URLs to the API.

## 9. Testing and acceptance plan

### 9.1 Backend tests

- Custom user manager, normalized unique email, role assignment rules, password hashing, token rotation, logout invalidation, reset/verification token expiry.
- Anonymous public read access and filtering; no pending/rejected/suspended records or private fields in public responses.
- Permission matrix for anonymous, patient, doctor, Hospital Admin of hospital A, Hospital Admin of hospital B, and Platform Admin.
- Tenant isolation across list, detail, update, delete, nested department/doctor/service IDs, and submitted forged `hospital_id`.
- Hospital application transaction, status transitions, required rejection/suspension reason, audit history, and prohibition on self-approval.
- Same-hospital department/doctor/service constraints; unique codes/names; non-negative prices; safe department deletion behavior.
- Doctor approval races/idempotency and no duplicate profile/affiliation creation; verify transaction rollback on failure.
- Pagination/filter/order validation, bounded search, upload type/size checks, and consistent error response shapes.
- Dashboard statistics match seeded data; no hardcoded counts.

### 9.2 Frontend integration checks

- Public routes work anonymously; search query params persist across refresh/back-forward; empty/loading/error states are distinct.
- Hospital Admin cannot reach another hospital's data by editing URL/body; account with revoked membership loses access.
- Platform workflows update status counts, queues, and visibility after refresh.
- Doctor request approval updates doctor and affiliation data once; duplicate submissions/approvals do not produce duplicate doctors.
- Existing route aliases and details, public search, image fallback, and responsive screens continue to work.

## 10. Dependency-aware implementation order

1. Confirm this blueprint's role/multi-affiliation and canonical service-price decisions.
2. Create backend project/settings, environment template, MySQL connection, health check, and API error/pagination conventions. Do not commit credentials.
3. Implement custom User, role grants, hospital memberships, and initial migration before any other migrations.
4. Implement Hospital registration/status history, email flows, and Platform Admin verification with permissions and tests.
5. Implement Department, Facility, HospitalService, DiagnosticTest, image/document handling and hospital-isolation tests.
6. Implement DoctorProfile, DoctorAffiliation, doctor request workflow, and concurrency/idempotency tests.
7. Implement public discovery/search/detail APIs and dashboard aggregates; verify only approved public data is returned.
8. Wire frontend Axios/auth provider and integrate one module at a time, retaining current design and routes.
9. Run a demo-data mapping/migration review; reconcile duplicate IDs and avoid publicly exposing unapproved admin records.
10. Add deployment, backup, monitoring, email, and production media-storage configuration only when deployment target is known.

## 11. Reconciliation with existing documentation

The existing `project_blueprint.md`, `architecture.md`, and `database_design.md` are useful historical design references but contain proposals that do not fully reflect the completed UI. For Milestone 6.1 planning, this document is the newer proposal and should be treated as authoritative where they differ:

- Older docs use a single `User.role` plus one `hospital_id`; this blueprint uses multiple role grants and explicit hospital-admin memberships to answer the multi-role requirement safely.
- Older hospital statuses omit `suspended`; the current Platform Admin UI supports suspension and reinstatement, so this blueprint includes both and records status history.
- Older database docs list separate `ConsultationFee`, `HospitalService`, `DiagnosticTest`, and `ScanService` stores without reconciling current UI overlap. This proposal uses a canonical priced service record plus specialized diagnostic tests and explicitly blocks duplicate public pricing sources.
- Older docs assume a doctor belongs to one hospital; this blueprint separates doctor identity from hospital affiliation to support the requested doctor role and affiliation requests. The current frontend can initially use one affiliation.
- Older route examples use `/hospital-admin/*`; actual current React paths use `/hospital/*`. API resource names may differ, but React Router URLs should remain intact.
- Older roadmap material suggests user management and review/rating features; current user-management UI is still a placeholder and reviews are not included in the MVP.
- The frontend currently has no backend services, API client, role guards, Leaflet view, or real authentication. Those are future integration tasks, not facts about the current implementation.

## 12. Milestone 6.7 stabilization audit

- The backend endpoint inventory, accepted methods, role boundaries, request/response shapes, common error codes, and frontend route-to-API integration mapping are maintained in [api_reference.md](./api_reference.md).
- The patient registration path now creates the account and patient role atomically, handles a concurrent duplicate-email constraint as a validation response, and rejects malformed phone values. Hospital registration rejects whitespace-only names/cities/states and invalid phone values.
- Platform reviewers who also hold an active membership for the target hospital cannot approve, reject, suspend, or reinstate that hospital. Platform hospital list serialization prefetches active applicant memberships to avoid per-row queries.
- The database health probe logs database exceptions without returning internal error details. Production settings default to `DEBUG=false`, reject missing/placeholder signing keys, and default refresh/CSRF cookies to Secure when debug is disabled.
- `config.settings_test` explicitly uses SQLite. MySQL development remains `healthnav_backend`; the legacy `healthnav` database is not a target for this project.
- Dashboard aggregates, email verification, public global department search, hospital-admin doctor-profile CRUD, and doctor portal UI remain future gaps. Milestone 7.1 implements authentication stabilization and password reset.
