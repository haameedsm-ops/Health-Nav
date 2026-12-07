# HealthNav API Reference and Frontend Integration Plan

**API base:** `/api/v1` in frontend development through the Vite proxy; direct backend testing uses `http://127.0.0.1:8000/api/v1`
**Contract source:** Current Django URL configuration, views, serializers, and permission classes.  
**Status:** Backend endpoints reflect Milestones 6.2–6.7. Public authentication, hospital/doctor discovery, and service/diagnostic price comparison are integrated in Milestones 7.1–7.4; hospital-admin and platform-admin demo modules remain separate.

## Conventions

- Unless noted otherwise, request and response bodies use JSON.
- Public endpoints allow anonymous access. Protected endpoints use `Authorization: Bearer <access-token>`.
- Paginated list responses use `{ "count": n, "next": url|null, "previous": url|null, "results": [...] }`.
- Detail responses are serialized objects unless the endpoint is noted as wrapped.
- DRF validation and permission errors use `{ "success": false, "error": { "code": "...", "message": "...", "details": ... } }`.
- Common statuses: `400` invalid input, `401` missing/invalid authentication, `403` forbidden/CSRF failure, `404` resource absent or outside the caller's tenant, `409` invalid state transition or duplicate resource, `429` may be returned by infrastructure rate limits if configured. There is no application-level throttling configured in this milestone.
- Resource `DELETE` operations are soft deactivations and return `204` with no body. A successful create returns `201`; ordinary reads, updates, and decisions return `200`.
- `GET /api/v1/hospitals/` and `GET /api/v1/hospitals/<id>/` are the public hospital list/detail routes. Public child resources and public doctors use `/api/v1/public/...`.

## Authentication and account endpoints

| Method and URL | Purpose / access | Request fields | Success response |
|---|---|---|---|
| `POST /auth/register/patient/` | Public patient registration | `full_name`, `email`, `password`; optional `phone` | `201` `{success, user, access}`; refresh JWT is an HttpOnly cookie |
| `POST /auth/token/` | Public login | `email`, `password` | `200` `{success, access, user}`; refresh JWT is an HttpOnly cookie |
| `POST /auth/token/refresh/` | Public refresh; JSON clients send `refresh`, cookie clients send the CSRF cookie and matching `X-CSRFToken` | `refresh` (optional only when using the cookie) | `200` `{success, access}` and rotated refresh cookie |
| `POST /auth/logout/` | Authenticated account, any role | Optional `refresh` (or cookie plus matching CSRF token) | `200` `{success, message}`; supplied refresh token is blacklisted |
| `POST /auth/password-reset/request/` | Public password reset request; generic response does not reveal account existence | `email` | `200` generic instructions response; registered active accounts receive a console or SMTP email |
| `POST /auth/password-reset/confirm/` | Public password reset confirmation | `token`, `new_password`, `confirm_password` | `200` success; the token is consumed and outstanding refresh tokens are blacklisted |
| `POST /auth/activate/confirm/` | Public, single-use account activation | `token`, `new_password`, `confirm_password` | `200` after purpose, role, account, and membership checks pass; token consumption is atomic |
| `GET /auth/me/` | Authenticated account, any role | None | User summary: `id`, `full_name`, `email`, `phone`, activation/verification status, active `roles`, and active `hospital_memberships` |
| `PATCH /auth/me/` | Authenticated account, any role | `full_name`, `phone` | Updated user summary; role/email/activation/membership fields are read-only |
| `POST /auth/register/doctor/` | Public doctor account registration | `full_name`, `email`, `password`; optional `phone`, `display_name`, `qualifications`, `specialization`, `experience_years`, `registration_number`, `biography`, `languages`, `consultation_fee`, `currency` | `201` `{success, profile, access}`; refresh JWT is an HttpOnly cookie; credentials are not submitted or verified and profile starts `not_submitted` |
| `POST /platform/doctors/registrations/{doctor_id}/activation/resend/` | Platform Admin; approved doctor whose account still requires activation | None | `200` safe status message; email is sent to the doctor's account email; a five-minute cooldown returns `429` |
| `POST /platform/hospitals/applications/{hospital_id}/administrators/{admin_id}/activation/resend/` | Platform Admin; approved hospital and its eligible unactivated administrator | None | `200` safe status message; email is sent to the administrator account email; a five-minute cooldown returns `429` |

Patient/doctor duplicate registration and field validation return `400`. Hospital registration is public and creates the authorized representative account and pending hospital application in one transaction. Duplicate identities return `409`; credentials are never returned and the applicant is not automatically logged in. Approved but unactivated doctor and hospital administrator accounts receive a single-use activation email. Hospital activation is bound to the exact administrator membership and does not use the hospital contact email.

Existing active accounts remain active. Legacy doctor activation tokens can still be consumed only if the account meets current doctor eligibility requirements; legacy hospital activation tokens without a bound administrator membership are rejected and must be replaced through the authorized resend endpoint.

Example patient registration:

```json
{
  "full_name": "A fictional patient",
  "email": "patient@example.test",
  "password": "Use-a-unique-strong-password",
  "phone": "+91 98765 43210"
}
```

Example login:

```json
{
  "email": "patient@example.test",
  "password": "Use-a-unique-strong-password"
}
```

### Cookie and token handling

Access tokens are short-lived and should be kept in frontend memory. Do not persist access or refresh JWTs in `localStorage`. The refresh JWT is set as an HttpOnly cookie under `/api/v1/auth/`; browser cookie-based refresh/logout requests must send the CSRF cookie value in `X-CSRFToken`. Non-browser clients may submit the refresh token in JSON. Refresh rotates and blacklists the previous token. Logout requires an access token and blacklists a supplied refresh token.

The frontend keeps the access token in memory, sends it as a Bearer token for authenticated API requests, and uses a single shared refresh request when protected API calls return `401`. On startup it attempts cookie-based refresh and then loads `/auth/me/`; invalid sessions are treated as signed out. Logout clears frontend state even when the server is unreachable and records a non-secret local sign-out marker so the same browser does not immediately restore the remaining cookie. Explicit login or registration clears that marker. For local development with the default API URL, open Vite at `http://127.0.0.1:5173` and configure backend `CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173`; matching the hostname is necessary for the `SameSite=Lax` refresh cookie. Alternatively, consistently use `localhost` for both frontend and API.

## Hospital registration, profiles, and platform review

| Method and URL | Purpose / access | Request fields | Success response |
|---|---|---|---|
| `POST /hospitals/registration/` | Public; creates representative account when anonymous, then pending hospital, active membership, private document, and initial status event transactionally | Multipart: `full_name`, `email`, `password` (anonymous only); `authorized_representative=true`, hospital contact/address fields, required `registration_number`, `registration_type`, and `registration_document`; optional `phone`, `established_year`, `description`, `website` | `201` `{success, message, hospital_id, application}`; no password or token |
| `GET /hospitals/my-application/` | Authenticated applicant; only their active-membership applications | None | Paginated applicant application summaries, including status, status history, and rejection reason |
| `POST /hospitals/<hospital_id>/application-response/` | Authenticated active applicant for their own hospital; only while additional information is requested | Multipart `response` and/or `registration_document` | Updated applicant application with `resubmitted` status |
| `GET /hospitals/<hospital_id>/profile/` | Active member of an approved hospital | None | Hospital profile |
| `PATCH /hospitals/<hospital_id>/profile/` | Active member of an approved hospital | Profile fields: `name`, `hospital_type`, `established_year`, `description`, `website`, `address`, `city`, `state`, `postal_code`, `contact_email`, `contact_phone`, coordinates, bed count, emergency/24-hour availability, and opening/closing times. Verified `registration_number` and `registration_type` cannot be changed through profile management | Updated hospital profile |
| `GET /hospitals/<hospital_id>/activity/` | Active member of the specified approved hospital | None | Up to 10 latest hospital status events; never includes another hospital's events |
| `GET /hospitals/` | Public | Optional `search`, `city`, `type`, pagination | Paginated approved hospital summaries |
| `GET /hospitals/<hospital_id>/` | Public | None | Approved hospital public profile |
| `GET /platform/hospitals/applications/` | Platform Admin | Optional `status` (`pending`, `under_review`, `needs_information`, `resubmitted`, `approved`, `rejected`, `suspended`), `search`, `ordering=created_at|-created_at`, pagination | Paginated review records, applicant email, private-document metadata, and status history; defaults to pending-first review order |
| `GET /platform/hospitals/applications/<hospital_id>/` | Platform Admin | None | Full hospital review record and status history |
| `GET /platform/hospitals/applications/<hospital_id>/documents/<document_id>/` | Platform Admin only | None | Private attachment download; access is audited and response is non-cacheable |
| `POST /platform/hospitals/applications/<hospital_id>/begin-review/` | Platform Admin; pending or resubmitted | Empty JSON object | `200` `{success, hospital}` with `under_review` status |
| `POST /platform/hospitals/applications/<hospital_id>/request-information/` | Platform Admin; pending, under review, or resubmitted | Required nonblank `reason` describing the requested information | `200` `{success, hospital}` with `needs_information` status |
| `POST /platform/hospitals/applications/<hospital_id>/approve/` | Platform Admin; pending, under review, or resubmitted | Empty JSON object | `200` `{success, hospital}` |
| `POST /platform/hospitals/applications/<hospital_id>/reject/` | Platform Admin; pending, under review, or resubmitted | Required nonblank `reason` | `200` `{success, hospital}` |
| `POST /platform/hospitals/<hospital_id>/suspend/` | Platform Admin; approved only | Required nonblank `reason` | `200` `{success, hospital}` |
| `POST /platform/hospitals/<hospital_id>/reinstate/` | Platform Admin; suspended only | Optional `reason` | `200` `{success, hospital}` |

Platform status transitions are audited and transactionally locked. A user with an active Hospital Admin membership cannot review that same hospital, even if they also hold the Platform Admin role. Only approved hospitals appear in public listings.

Hospital registration example (multipart; include a real local document path):

```powershell
curl.exe -X POST http://127.0.0.1:8000/api/v1/hospitals/registration/ `
  -F "full_name=Authorized Representative" `
  -F "email=representative@example.test" `
  -F "password=Use-a-unique-strong-password" `
  -F "authorized_representative=true" `
  -F "name=Northstar Medical Centre" `
  -F "hospital_type=Multispeciality" `
  -F "registration_number=HN-2026-001" `
  -F "registration_type=State Health Authority" `
  -F "address=10 Lake Road" `
  -F "city=Pune" `
  -F "state=Maharashtra" `
  -F "postal_code=411001" `
  -F "contact_email=contact@example.test" `
  -F "contact_phone=+91 98765 43210" `
  -F "registration_document=@C:\path\to\registration.pdf"
```

Registration documents are content-validated PDF/PNG/JPEG files up to 10 MB and stored outside public media/static paths. Configure `PRIVATE_VERIFICATION_STORAGE_ROOT` as an absolute private directory with service-account-only access. No email verification or email notification provider is configured; application status and additional-information responses are available after sign-in.

## Hospital departments, facilities, services, and diagnostics

All management routes below require an active membership for `<hospital_id>` or Platform Admin access to an **approved** hospital. Child resource querysets are scoped to that hospital, so a child ID belonging to another hospital returns `404`. Collection routes support `GET` and `POST`; item routes support `GET`, `PUT`, `PATCH`, and `DELETE`.

| Resource | Collection URL | Item URL | Create/update fields |
|---|---|---|---|
| Departments | `/hospitals/<hospital_id>/departments/` | `/hospitals/<hospital_id>/departments/<department_id>/` | `name`, optional `description`, optional `head_of_department`, optional `is_active` |
| Facilities | `/hospitals/<hospital_id>/facilities/` | `/hospitals/<hospital_id>/facilities/<facility_id>/` | `name`, `category`, optional `description`, `availability`, optional `opening_time`, `closing_time`, `charges`, `is_active` |
| Services | `/hospitals/<hospital_id>/services/` | `/hospitals/<hospital_id>/services/<service_id>/` | `name`, optional same-hospital active `department`, `category`, optional `description`, `price`, `currency`, `is_available`, `is_active` |
| Diagnostics | `/hospitals/<hospital_id>/diagnostics/` | `/hospitals/<hospital_id>/diagnostics/<diagnostic_id>/` | `name`, `category`, `price`, optional same-hospital active `department`, `code`, `description`, `currency`, `turnaround_time_minutes`, `is_available`, `is_active` |

Creates return `201` serialized records; reads and updates return `200`; deletes soft-deactivate and return `204`. Duplicate normalized department/facility/service names and duplicate diagnostic codes per hospital are rejected. Prices and facility charges cannot be negative; currencies are three-letter codes; department relationships must belong to the same hospital. A department head must be an active, verified doctor with an approved active affiliation to that hospital.

Public child collections and details are anonymous GET-only:

| Resource | Collection | Detail |
|---|---|---|
| Departments | `/public/hospitals/<hospital_id>/departments/` | `/public/hospitals/<hospital_id>/departments/<department_id>/` |
| Facilities | `/public/hospitals/<hospital_id>/facilities/` | `/public/hospitals/<hospital_id>/facilities/<facility_id>/` |
| Services | `/public/hospitals/<hospital_id>/services/` | `/public/hospitals/<hospital_id>/services/<service_id>/` |
| Diagnostics | `/public/hospitals/<hospital_id>/diagnostics/` | `/public/hospitals/<hospital_id>/diagnostics/<diagnostic_id>/` |

Public child records must be active and belong to an approved hospital. Unavailable facilities, services, and tests are excluded. Public facility responses expose current availability and supported public details, but not the internal `is_active` flag or timestamps. Public service/test responses contain only public listing fields; internal active/availability flags, timestamps, and diagnostic codes are excluded. List responses are paginated.

## Pricing comparisons

Both endpoints are anonymous, GET-only, paginated, and read current database records. Only priced, active, available records of approved hospitals are returned.

| Method and URL | Filters | Response |
|---|---|---|
| `GET /public/compare/services/` | `name`, `category`, `city`, `hospital`, `min_price`, `max_price`, `ordering=price_asc|price_desc`, `page`, `page_size` | Paginated service price rows with hospital, department, description, category, price, and currency |
| `GET /public/compare/diagnostics/` | Same filters; categories are diagnostic categories | Paginated diagnostic price rows with hospital, department, description, category, published price/currency, and turnaround time |

Invalid categories, hospital IDs, decimal bounds, ordering, or `min_price > max_price` return `400`.

## Doctor profile and affiliation workflows

| Method and URL | Purpose / access | Request fields | Success response |
|---|---|---|---|
| `GET /doctors/me/` | Doctor role; own profile | None | Private doctor profile |
| `PATCH /doctors/me/` | Doctor role; own profile | `experience_years`, `biography`, `languages`, `consultation_fee`, `currency` | Updated private doctor profile; credential fields and verification/reviewer fields are read-only |
| `GET /doctors/me/status/` | Doctor role; own verification status | None | Current credential status, requested information, documents metadata, review history; no document URLs |
| `POST /doctors/me/verification/` | Doctor role; own profile; not submitted, information requested, or currently verified | `professional_category`, `display_name`, `qualifications`, `registration_number`, `issuing_council`; optional `specialization`, `registration_date` | Submitted as `pending` or `resubmitted`; changing verified credentials temporarily removes verified visibility until review |
| `GET /doctors/me/verification/documents/` | Doctor role; own metadata only | None | Supporting document metadata; file bytes are never returned |
| `POST /doctors/me/verification/documents/` | Doctor role; own profile; before submission, when information is requested, or while updating verified credentials | Multipart `document_type`, `file`; PDF/PNG/JPEG, validated content, max 10 MB per file and 10 files | `201` document metadata without a URL |
| `GET /doctors/affiliations/` | Doctor role; own affiliations only | None | Paginated affiliations |
| `POST /doctors/affiliations/` | Doctor role; target hospital must be approved | `hospital` ID, optional `department` ID and `designation` | `201` affiliation request, initially pending |
| `GET /doctors/affiliations/<affiliation_id>/` | Doctor role; own affiliation only | None | Affiliation details |
| `POST /doctors/affiliations/<affiliation_id>/cancel/` | Doctor role; own pending request only | Empty JSON object | Updated revoked affiliation |
| `GET /doctors/invitations/` | Doctor role; invitations for the authenticated doctor only | None | Paginated received invitations |
| `POST /doctors/invitations/<invitation_id>/respond/` | Invited doctor only; pending and unexpired invitation | `action`: `accept` or `reject` | Updated invitation; acceptance creates a pending affiliation, which still requires hospital approval |
| `GET /hospitals/<hospital_id>/doctor-directory/` | Hospital manager for this hospital | Optional `search` | Verified, active, activated doctors eligible for invitation |
| `GET /hospitals/<hospital_id>/doctor-invitations/` | Hospital manager for this hospital | Optional invitation `status`, pagination | Sent invitations for this hospital |
| `POST /hospitals/<hospital_id>/doctor-invitations/` | Hospital manager for this hospital; eligible verified doctor only | `doctor`, optional `department`, optional `designation` and `message` | `201` invitation and `email_notification_sent`; raw invitation token is never returned |
| `GET /hospitals/<hospital_id>/doctor-invitations/<invitation_id>/` | Hospital manager for this hospital | None | Invitation details |
| `POST /hospitals/<hospital_id>/doctor-invitations/<invitation_id>/cancel/` | Hospital manager for this hospital; pending invitation only | Empty JSON object | Updated cancelled invitation |
| `GET /hospitals/<hospital_id>/doctor-requests/` | Active member or Platform Admin for approved hospital | Optional `status`, pagination | Paginated requests; includes doctor contact/registration information for review |
| `GET /hospitals/<hospital_id>/doctor-requests/<request_id>/` | Same hospital manager scope | None | Request details |
| `POST /hospitals/<hospital_id>/doctor-requests/<request_id>/approve/` | Same hospital manager; pending only; cannot self-review | Empty JSON object | Updated request |
| `POST /hospitals/<hospital_id>/doctor-requests/<request_id>/reject/` | Same hospital manager; pending only; cannot self-review | Required nonblank `reason` | Updated request with rejection reason |
| `GET /hospitals/<hospital_id>/doctors/` | Same hospital manager scope | Pagination | Verified doctors with active approved affiliation to this hospital |
| `GET /platform/doctors/registrations/` | Platform Admin | Optional verification `status`, pagination | Paginated submitted review records; `not_submitted` profiles are excluded unless explicitly requested |
| `GET /platform/doctors/registrations/<doctor_id>/` | Platform Admin | None | Private doctor review record and verification history |
| `GET /platform/doctors/registrations/<doctor_id>/documents/<document_id>/` | Platform Admin only | None | Private attachment download; access is audited and response is non-cacheable |
| `POST /platform/doctors/registrations/<doctor_id>/approve/` | Platform Admin; pending or resubmitted profile with required credentials | Empty JSON object | Updated doctor profile and audit event |
| `POST /platform/doctors/registrations/<doctor_id>/reject/` | Platform Admin; pending or resubmitted profile | Required nonblank `reason` | Updated doctor profile with rejection reason |
| `POST /platform/doctors/registrations/<doctor_id>/request-information/` | Platform Admin; pending or resubmitted profile | Required nonblank `reason` describing the needed information | Updated profile; doctor may submit updated credentials |
| `GET /public/doctors/` | Public | `name`, `specialization`, `hospital` (ID or name), `department` (ID or name), `city`, `min_fee`, `max_fee`, `min_experience`, `max_experience`, `ordering=name|-name|fee|-fee|experience|-experience`, pagination | Paginated public-safe doctor profiles and approved public affiliations |
| `GET /public/doctors/<doctor_id>/` | Public; visible doctors only | None | Public-safe doctor profile; hidden/unverified doctors return `404` |

Doctor registration creates an account only; it does not assert professional verification. Categories include modern medicine, dentistry, Ayurveda, yoga/naturopathy, Unani, Siddha, homeopathy, nursing, pharmacy, physiotherapy, and other healthcare professions. No registry API is claimed or invoked. Supporting documents are stored outside public media/static roots, have no public URL, are content-validated, and can be streamed only by Platform Admin reviewers. Public doctor serialization exposes a verified flag/category only for otherwise publicly visible, approved doctors and excludes account email/phone, registration number, issuing council, documents, review notes, password, and JWTs. Hospital review records intentionally expose doctor contact/registration information only to authorized hospital administrators; they do not expose verification documents. Credential verification remains separate from hospital affiliation approval.

## Health endpoint

| Method and URL | Access | Success response | Failure |
|---|---|---|---|
| `GET /health/` | Public | `200` `{ "status": "healthy", "database": "connected" }` | `503` `{ "status": "unhealthy" }`; database exception details are logged server-side, not returned |

## Frontend integration plan

### Milestone 7.2 public hospital discovery

The public hospital directory and detail pages use the live Django APIs. `/search` sends `q`, `city`, `department`, `facility`, `type`, `sort`, and pagination parameters to the approved-hospital list endpoint. `/hospitals/:id` fetches the approved hospital, public departments, facilities, services, diagnostics, and professionally verified doctors with an approved affiliation to that exact hospital. The homepage featured section fetches the first approved hospitals.

The public list supports `search` and `q` name/location searches, exact `city`, exact `type`, repeated `department` filters, and repeated `facility` filters. Filters and public child collections exclude inactive and unavailable records. Public detail and child endpoints return `404` for pending, rejected, suspended, or nonexistent hospitals.

Patient login, patient registration, public hospital application submission and status tracking, session restoration, and logout are connected to the endpoints above. The hospital administration pages listed below use the scoped live APIs; legacy demo-storage modules are retained where they are no longer on the active route.

| Existing frontend page/workflow | API mapping and request/response | Authentication |
|---|---|---|
| `/login` | `POST /auth/token/`; access token stays in memory; same-origin `/api/v1` proxy restores the HttpOnly refresh cookie and CSRF flow | Public; redirects based on backend roles/memberships |
| `/password-reset` | `POST /auth/password-reset/request/`; always show the generic result | Public |
| `/password-reset/confirm/:token` | `POST /auth/password-reset/confirm/`; verify the token, match and validate passwords, then return to login | Public |
| `/register` | `POST /auth/register/patient/`; map `fullName` to `full_name`; API returns `access` and `user`, so registration establishes the session | Public |
| `/register/hospital` | `POST /hospitals/registration/`; submit only hospital fields and associate the application with the signed-in account; status remains pending until Platform Admin review | Authenticated applicant |
| `/`, `/search` | `GET /hospitals/`; map current search `q` to API `search`; map `type` and `city`; department/facility filters require aggregating child collections or filtering fetched records because hospital list has no department/facility query filter | Public |
| `/hospitals/:id` | `GET /hospitals/<id>/`, then fetch the public departments, facilities, services, diagnostics collections as needed | Public |
| `/doctors` | `GET /public/doctors/`; debounced name, specialization, hospital, and minimum-experience filters; follows API pagination | Public |
| `/doctors/:id` | `GET /public/doctors/<id>/`; displays public profile data and all approved hospital affiliations | Public |
| `/compare` | `GET /public/compare/services/` or `/public/compare/diagnostics/`; search and filter by name, category, city, approved hospital, and price; sort and paginate published prices | Public |
| `/departments` | Aggregate departments from approved hospitals using public hospital and department lists; API has no global department endpoint | Public |
| Hospital Admin dashboard | Aggregate selected hospital profile, doctor/resource counts, pending affiliation requests and invitations; recent approval activity comes from `/hospitals/<id>/activity/`. The public portal link targets `/hospitals/<id>` | Active member of the selected approved hospital |
| Hospital Admin profile | Resolve selected `hospital_id` from `/auth/me/` `hospital_memberships`, then GET/PATCH `/hospitals/<id>/profile/`. Registration identifiers and platform-controlled approval fields are read-only/protected | Active member of the selected approved hospital |
| Hospital Admin doctors | GET `/hospitals/<id>/doctors/`; this is a verified/approved affiliation directory. Admin-side create/edit/delete of doctor profiles is not provided; doctors register and request affiliation themselves | Hospital Admin membership or Platform Admin |
| Hospital Admin departments/facilities/services/diagnostics | Use the corresponding collection/item endpoints above; map local demo IDs to API IDs and enforce same-hospital department references | Hospital Admin membership; approved hospital for directory writes |
| `/hospital/doctor-requests` | GET review queue/detail; POST approve/reject routes; reconcile status and rejection reason from the server | Hospital Admin membership |
| `/hospital/fees` | Consultation-category `HospitalService` records, through the same hospital-scoped service API | Hospital Admin membership; approved hospital |
| Platform Admin hospital directory/approvals | GET `/platform/hospitals/applications/?status=...`; detail and approve/reject/suspend/reinstate endpoints. The route is named `applications` but lists all statuses | Platform Admin |
| Platform Admin dashboard | Hospital counts, latest registrations, recent status history, and pending queue are loaded from the hospital application list API; no summary endpoint exists | Platform Admin |
| Platform Admin doctor verification | `/platform/professional-verifications` uses the private review queue and authenticated document download endpoints | Platform Admin |
| Doctor portal | Includes professional verification application/status, profile, and separate affiliation workflows | Doctor role |

Remaining frontend demo sources include `mockDepartments`; hospital-admin modules use separate `hospital*Demo` modules/localStorage; Platform Admin uses `platformHospitalsDemo`. They contain fictional records and unrelated demo identifiers. Public hospital/doctor/service/diagnostic discovery uses live APIs and does not fall back to those stores. Do not bulk-import or mix demo stores with live API results. Use the authenticated user's returned membership IDs to select the hospital; never trust a hospital ID supplied by localStorage as authorization.

## Setup and operations

1. In `backend`, create/activate a virtual environment and install `requirements.txt`.
2. Copy `.env.example` to `.env`; set a unique `DJANGO_SECRET_KEY` (for example, generate one with `python -c "import secrets; print(secrets.token_urlsafe(64))"`), configure MySQL credentials, and use `MYSQL_DATABASE=healthnav_backend`.
3. Use `DJANGO_DEBUG=true` only for local development. For production set `DJANGO_DEBUG=false`, set `REFRESH_COOKIE_SECURE=true`, configure `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, HTTPS termination, and a production database account.
4. Review the database target and plan before migrations. Never use or alter the legacy `healthnav` database.

```powershell
cd D:\Users\HP\Desktop\Health-Nav_new\backend
python manage.py check
python manage.py showmigrations
python manage.py migrate --plan
# Back up healthnav_backend before any planned schema change.
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

Tests use SQLite at `backend/test.sqlite3` through `config.settings_test.py`; this is separate from the configured MySQL development database.

```powershell
python manage.py check --settings=config.settings_test
python manage.py makemigrations --check --dry-run
python manage.py test apps --settings=config.settings_test --parallel 1
```

## Current limitations

- Password reset, email delivery configuration, frontend reset routes, and refresh-cookie session restoration are implemented in Milestone 7.1. Email verification, uploads, dashboard aggregates, and global departments remain outside the current milestone.
- No hospital admin endpoint to create doctor profiles; the doctor self-registration/affiliation workflow is the supported path.
- Hospital invitations are accepted only from the authenticated doctor's in-app inbox. Notification emails direct the doctor to log in and review the invitation; they do not contain a public acceptance link or raw invitation token.
- No appointments, payments, patient medical records, reviews, or live bed telemetry.
- No application-level rate limits are currently configured. Apply appropriate deployment-level throttling and monitoring before public production exposure.
