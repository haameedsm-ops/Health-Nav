# HealthNav Backend

## Prerequisites

- Windows PowerShell
- Python 3.12 or 3.14
- MySQL Server 8.4
- A local MySQL user and database for HealthNav

## Windows setup

```powershell
cd D:\Users\HP\Desktop\Health-Nav_new\backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env` and set real local MySQL credentials and a secure `DJANGO_SECRET_KEY`. Never commit `.env`.

Create the configured development database only if it does not already exist:

```sql
CREATE DATABASE healthnav_backend
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Never point this backend at the legacy `healthnav` database. Its migration history and data are separate and must not be modified by these instructions.

## Database migrations

```powershell
python manage.py showmigrations
python manage.py migrate --plan
# Back up healthnav_backend and verify the backup before applying schema changes.
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 127.0.0.1:8000
```

MySQL credentials are read from `.env`. The application is configured for MySQL; SQLite is only used by `config.settings_test.py`.

## Tests

```powershell
python manage.py check --settings=config.settings_test
python manage.py test apps.accounts.tests apps.hospitals.tests apps.doctors.tests --settings=config.settings_test -v 2
```

## API endpoints

The list below is a quick overview. The complete endpoint inventory (methods, roles, request and response shapes, status codes, and frontend integration mapping) is in [../docs/api_reference.md](../docs/api_reference.md).

- `GET /api/v1/health/`
- `POST /api/v1/auth/register/patient/`
- `POST /api/v1/auth/token/`
- `POST /api/v1/auth/token/refresh/`
- `POST /api/v1/auth/logout/`
- `GET /api/v1/auth/me/`
- `PATCH /api/v1/auth/me/`
- `POST /api/v1/hospitals/registration/` (public multipart hospital application)
- `GET /api/v1/hospitals/my-application/` (applicant's applications)
- `GET, PATCH /api/v1/hospitals/<hospital_id>/profile/` (active hospital admin)
- `GET /api/v1/hospitals/` and `GET /api/v1/hospitals/<hospital_id>/` (approved hospitals only)
- `GET, POST /api/v1/hospitals/<hospital_id>/departments/`
- `GET, PATCH, DELETE /api/v1/hospitals/<hospital_id>/departments/<department_id>/`
- Equivalent hospital-scoped `/facilities/`, `/services/`, and `/diagnostics/` CRUD routes
- `GET /api/v1/public/hospitals/<hospital_id>/{departments,facilities,services,diagnostics}/`
- `GET /api/v1/public/hospitals/<hospital_id>/{departments,facilities,services,diagnostics}/<resource_id>/`
- `GET /api/v1/public/compare/services/` and `/api/v1/public/compare/diagnostics/`
- `POST /api/v1/auth/register/doctor/`
- `GET, PATCH /api/v1/doctors/me/`; `GET /api/v1/doctors/me/status/`
- `POST /api/v1/doctors/me/verification/` and `GET, POST /api/v1/doctors/me/verification/documents/`
- `GET, POST /api/v1/doctors/affiliations/`; `GET /api/v1/doctors/affiliations/<id>/`
- `POST /api/v1/doctors/affiliations/<id>/cancel/`
- Hospital-scoped doctor requests and doctor directory under `/api/v1/hospitals/<hospital_id>/`
- Platform doctor verification under `/api/v1/platform/doctors/registrations/`
- `POST /api/v1/platform/doctors/registrations/<doctor_id>/activation/resend/` (Platform Admin)
- Public doctor directory: `GET /api/v1/public/doctors/` and `GET /api/v1/public/doctors/<doctor_id>/`
- `GET /api/v1/platform/hospitals/applications/` and
  `GET /api/v1/platform/hospitals/applications/<hospital_id>/` (Platform Admin)
- `POST /api/v1/platform/hospitals/applications/<hospital_id>/administrators/<admin_id>/activation/resend/` (Platform Admin)
- `GET /api/v1/platform/hospitals/applications/<hospital_id>/documents/<document_id>/` (Platform Admin; private audited download)
- `POST /api/v1/platform/hospitals/applications/<hospital_id>/begin-review/`
- `POST /api/v1/platform/hospitals/applications/<hospital_id>/request-information/` (requires a reason)
- `POST /api/v1/platform/hospitals/applications/<hospital_id>/approve/`
- `POST /api/v1/platform/hospitals/applications/<hospital_id>/reject/` (requires a reason)
- `POST /api/v1/platform/hospitals/<hospital_id>/suspend/` (requires a reason)
- `POST /api/v1/platform/hospitals/<hospital_id>/reinstate/`
- Django Admin: `/admin/`

Hospital registration is public: anonymous applicants submit representative account credentials, hospital details, and a private registration document in one multipart request. The account and pending application are created transactionally; credentials and access tokens are not returned, and the applicant signs in after submission. Applicants can access only their own applications and can respond only when additional information is requested. Operational hospital management requires an active membership to an approved hospital. Platform Admin review decisions and document downloads are permission-checked and audited. Public hospital data is limited to approved hospitals and active listings; public doctors must be verified and have an approved active affiliation to an approved hospital. Resource deletion uses soft deactivation.

## Account activation

Approval issues a one-time activation link only for an eligible, unactivated account. Doctor links require the approved doctor profile and its active doctor role. Hospital links bind the account to the exact active administrator membership and approved hospital; activation is refused if the account has ambiguous or additional active hospital memberships. Hospital activation emails go to the administrator account email, not the hospital's official contact email. Platform Admins can resend for an approved, still-unactivated account; a five-minute per-account cooldown applies, and each replacement revokes earlier outstanding links. Failed email delivery revokes the link and leaves the account inactive so an authorized resend can retry.

Existing active accounts remain active and are not mass-deactivated. Legacy doctor activation tokens remain usable only if the account still meets current doctor eligibility checks. Hospital activation tokens created before the membership-binding migration lack that binding and are rejected; an eligible approved account must receive a replacement through the Platform Admin resend action.

Platform hospital list filters accept `status`, `search`, and `ordering=created_at|-created_at`; the default order prioritizes pending applications. Public hospital search accepts `search`, `city`, and `type`. Price comparisons accept `name`, `category`, `city`, `hospital`, `min_price`, `max_price`, `ordering=price_asc|price_desc`, and standard pagination parameters. Public doctor filters accept `name`, `specialization`, `hospital`, `department`, `city`, `min_fee`, `max_fee`, `min_experience`, `max_experience`, `ordering`, and standard pagination parameters.

## Initial Platform Admin

From the backend directory, run `python manage.py create_platform_admin`. The command prompts for an email, name, password, and password confirmation, then creates the first Platform Admin using the configured default database (`healthnav_backend` unless `MYSQL_DATABASE` is overridden). It refuses to modify an existing account or bootstrap another Platform Admin. This is a trusted, local management command; there is no public Platform Admin signup API or frontend.

Example doctor registration (the response includes a short-lived access token; do not save it in browser local storage):

```powershell
curl.exe -X POST http://127.0.0.1:8000/api/v1/auth/register/doctor/ `
  -H "Content-Type: application/json" `
  -d "{\"full_name\":\"Aarav Kulkarni\",\"email\":\"aarav@example.com\",\"password\":\"Use-a-unique-strong-password\",\"qualifications\":\"MBBS, MD\",\"specialization\":\"Cardiology\",\"experience_years\":8}"
```

Example public price comparison:

```powershell
curl.exe "http://127.0.0.1:8000/api/v1/public/compare/diagnostics/?category=blood&city=Pune&min_price=100&max_price=1000&ordering=price_asc"
```

## JWT refresh cookie

Refresh tokens are stored in an HttpOnly, Secure-on-production, SameSite refresh cookie. Browsers should obtain the CSRF cookie and send it as `X-CSRFToken` for cookie-based refresh/logout requests. Access tokens should be kept in memory and long-lived refresh tokens must not be stored in browser `localStorage`.

For API clients that do not use browser cookies, refresh/logout accept a `refresh` field in the JSON body.

## Production settings

`DJANGO_DEBUG` defaults to `false`; `DJANGO_SECRET_KEY` must be set to a non-placeholder value. In production, set `REFRESH_COOKIE_SECURE=true`, configure `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`, and serve through HTTPS. For the full integration contract and current limitations, see [../docs/api_reference.md](../docs/api_reference.md).

Professional and hospital registration documents use private filesystem storage and have no public media URL. When `DJANGO_DEBUG=false`, configure `PRIVATE_VERIFICATION_STORAGE_ROOT` as an absolute directory outside the application, `MEDIA_ROOT`, `STATIC_ROOT`, and every web-served root. Restrict its filesystem permissions to the Django service account (including deployment-specific Windows ACLs); Platform Admin document downloads are streamed only through authenticated API routes and logged. Do not expose this directory through a web server or static/media route. Email verification and application email notifications are not configured; applicants receive in-app status and review-history feedback.
