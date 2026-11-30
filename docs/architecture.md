# HealthNav - System Architecture

## 1. Final Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend Core** | React, Vite, JavaScript | Component-based SPA and fast local bundling |
| **Routing** | React Router | Client-side navigation and role-protected routes |
| **HTTP Client** | Axios | Centralized API requests, JWT attachment, and error handling |
| **Icons & Styling** | Lucide React, Custom CSS | Clean icons and responsive custom CSS without heavy UI frameworks |
| **Maps** | Leaflet, OpenStreetMap | Interactive hospital map markers and location discovery |
| **Backend Core** | Python, Django | Core web framework, ORM, validation, and media handling |
| **REST API** | Django REST Framework (DRF) | Serializers, viewsets, filtering, pagination, and permissions |
| **Authentication** | JWT (`djangorestframework-simplejwt`) | Stateless access and refresh token authentication |
| **Database** | MySQL | Relational database for structured institutional data |
| **Version Control** | Git, GitHub | Source control and team collaboration |

---

## 2. System Architecture

HealthNav follows a decoupled client-server architecture where the React frontend communicates exclusively with the Django REST API over HTTP/JSON.

```text
+-----------------------+       Axios (JSON + JWT)       +---------------------------+
|                       | -----------------------------> |                           |
|  React Frontend       |                                |  Django + DRF API         |
|  (Vite + Router +     | <----------------------------- |  (Views, Serializers,     |
|   Leaflet Maps)       |       HTTP Responses           |   Permissions, Logic)     |
+-----------------------+                                +---------------------------+
                                                                       |
                                                                       | Django ORM
                                                                       v
                                                         +---------------------------+
                                                         |  MySQL Database           |
                                                         |  (11 MVP Entities)        |
                                                         +---------------------------+
```

### Communication Flow
1. **User Action**: A user interacts with a React page or form (e.g., searching hospitals or updating a doctor profile).
2. **Service Call**: The React component/hook invokes a function in `src/services/`.
3. **Axios Request**: The centralized Axios client attaches the base URL (`/api/v1/`) and `Authorization: Bearer <access_token>` header (if authenticated).
4. **DRF Processing**: Django routes the request to a DRF ViewSet/APIView, checks authentication and role-based permissions, validates input via Serializers, and executes business logic.
5. **Database Persistence**: Django ORM reads/writes to MySQL, enforcing schema, unique, and check constraints.
6. **JSON Response**: DRF returns a structured JSON response (or error payload) back to Axios, which updates React UI state.

---

## 3. Separate Frontend and Backend

- **Backend-Only Django**: Django acts strictly as a RESTful JSON API server (plus serving uploaded media files in local development). Django HTML templates (`templates/`, `render()`) are **not** used for application UI.
- **Frontend-Only React**: React owns 100% of UI rendering, page layouts, client-side routing, form state, and map visualization.
- **Benefits**: Clear separation of concerns, independent local development, and clean alignment with REST API design.

---

## 4. Proposed Folder Structure

### 4.1 Frontend (`frontend/`)

```text
frontend/
├── index.html
├── package.json
├── vite.config.js
├── .env.example
└── src/
    ├── app/                  # App root, router configuration, global providers
    │   ├── App.jsx
    │   └── router.jsx
    ├── assets/               # Static images, logos, fallback icons
    ├── components/           # Reusable UI primitives (Button, Card, Modal, Loader, EmptyState, MapView)
    ├── context/              # React Context providers (AuthContext)
    ├── features/             # Domain-specific UI & logic
    │   ├── auth/             # Login, Register, ProtectedRoute
    │   ├── hospitals/        # Search filters, hospital cards, profile tabs
    │   ├── doctors/          # Doctor cards, doctor join request form
    │   ├── hospitalAdmin/    # Hospital admin CRUD forms & request review UI
    │   └── platformAdmin/    # Hospital verification & user management UI
    ├── hooks/                # Custom hooks (useAuth, useDebounce, useFetch)
    ├── layouts/              # Page shells (PublicLayout, AuthLayout, HospitalAdminLayout, PlatformAdminLayout)
    ├── pages/                # Route-level pages (HomePage, SearchPage, HospitalDetailPage, etc.)
    ├── services/             # Central Axios instance & API modules
    │   ├── api.js            # Axios instance + interceptors
    │   ├── authService.js
    │   ├── hospitalService.js
    │   ├── doctorService.js
    │   └── adminService.js
    ├── styles/               # Global CSS (variables.css, reset.css, global.css, utilities.css)
    ├── utils/                # Formatters, coordinate helpers, constants, role helpers
    └── main.jsx              # Vite entry point
```

### 4.2 Backend (`backend/`)

The backend is organized into **3 focused Django apps** plus a shared `common/` module, avoiding unnecessary fragmentation while keeping each domain clean:

```text
backend/
├── manage.py
├── requirements.txt
├── .env.example
├── config/                   # Django project configuration
│   ├── settings.py           # DB, JWT, CORS, Media/Static, AUTH_USER_MODEL
│   ├── urls.py               # Root URLs mounting /api/v1/
│   ├── wsgi.py
│   └── asgi.py
├── common/                   # Shared backend utilities
│   ├── models.py             # TimeStampedModel (created_at, updated_at)
│   ├── permissions.py        # Role-based & hospital-isolation permissions
│   ├── pagination.py         # Standard PageNumberPagination
│   └── exceptions.py         # Consistent JSON error handler
├── apps/
│   ├── accounts/             # Custom User model, JWT auth, user management
│   │   ├── models.py         # User
│   │   ├── serializers.py
│   │   ├── views.py
│   │   └── urls.py
│   ├── hospitals/            # Hospital discovery, profile, & institutional resources
│   │   ├── models.py         # Hospital, HospitalImage, Department, Facility, HospitalService, DiagnosticTest, ScanService
│   │   ├── serializers.py
│   │   ├── views.py
│   │   ├── filters.py
│   │   └── urls.py
│   └── doctors/              # Doctors, fees, & join requests
│       ├── models.py         # Doctor, ConsultationFee, DoctorRegistrationRequest
│       ├── serializers.py
│       ├── views.py
│       └── urls.py
├── media/                    # Local media uploads (HospitalImage) in development
└── static/                   # Static files for DRF browsable API / Django admin
```

---

## 5. Frontend Architectural Conventions

- **Reusable Components**: Shared UI elements (`Button`, `Input`, `Select`, `Card`, `Badge`, `Modal`, `Pagination`, `HospitalMap`) live in `src/components/` and accept props without hardcoding API calls.
- **Layouts Separated from Pages**: `src/layouts/` defines navigation bars, sidebars, and footers (`PublicLayout`, `HospitalAdminLayout`, `PlatformAdminLayout`). Pages in `src/pages/` render inside these layouts via React Router `<Outlet />`.
- **Feature-Based Modules**: Domain-specific forms, tables, and filters live in `src/features/<domain>/` to keep `src/pages/` concise.
- **API Service Layer & Central Axios Config**:
  - `src/services/api.js` creates a single Axios instance with `baseURL: import.meta.env.VITE_API_BASE_URL`.
  - A request interceptor attaches the JWT access token from auth state.
  - A response interceptor handles `401 Unauthorized` (attempts token refresh once, or logs the user out cleanly).
- **Authentication State & Role-Based Routes**:
  - `AuthContext` stores the current user (`id`, `email`, `full_name`, `role`, `hospital_id`) and token state.
  - A `ProtectedRoute` wrapper checks authentication and `allowedRoles` before rendering `/hospital-admin/*` or `/admin/*` routes.
- **CSS Organization**:
  - `src/styles/variables.css` defines colors, spacing, typography, and breakpoints.
  - `src/styles/global.css` handles resets and base styles.
  - Feature/component stylesheets sit alongside their components or in `src/styles/` using consistent class naming.
- **Loading, Error, and Empty States**: Every data-fetching view explicitly handles loading spinners, API error banners with retry options, and friendly empty-state messages.

---

## 6. Backend Conventions

- **Django Models**:
  - All models inherit from `common.models.TimeStampedModel` (`created_at`, `updated_at`).
  - Database constraints (`UniqueConstraint`, `CheckConstraint`) and `clean()` methods enforce data integrity (e.g., `ConsultationFee` XOR, `Doctor` same-hospital `Department`, non-negative prices).
- **DRF Serializers**:
  - Separate read/list serializers from write/detail serializers where needed.
  - Explicit `read_only_fields` for sensitive or admin-controlled fields (`verification_status`, `verified_by`, `verified_at`, `rejection_reason` on `Hospital` for hospital admins).
- **API Views / ViewSets**:
  - Use DRF `ModelViewSet` for standard CRUD and `ReadOnlyModelViewSet` for public discovery endpoints.
  - Use `@action` decorators for workflow transitions (e.g., `approve`, `reject` on `Hospital` and `DoctorRegistrationRequest`).
- **Business Logic & Transactions**:
  - Multi-step operations (approving a `DoctorRegistrationRequest` and creating a `Doctor`, or switching a primary `HospitalImage`) run inside `django.db.transaction.atomic()`.
- **Filtering, Searching, & Pagination**:
  - Public list endpoints support DRF `SearchFilter`, `OrderingFilter`, and `django-filter` query parameters (`city`, `department`, `facility`, `service`, `max_fee`).
  - All list endpoints use standard page-number pagination.

---

## 7. API Conventions

- **API Prefix**: All endpoints are versioned under `/api/v1/`.
- **REST Naming**: Plural nouns with lowercase/kebab-case paths:
  - `/api/v1/auth/login/`, `/api/v1/auth/register/`, `/api/v1/auth/refresh/`, `/api/v1/auth/me/`
  - `/api/v1/hospitals/` (public approved list & detail)
  - `/api/v1/hospitals/{id}/departments/`, `/facilities/`, `/services/`, `/diagnostics/`, `/scans/`, `/doctors/`, `/fees/`, `/images/`
  - `/api/v1/doctors/` (public doctor search & detail)
  - `/api/v1/doctor-requests/` (public submission + hospital admin review `/approve/`, `/reject/`)
  - `/api/v1/hospital-admin/...` (hospital-scoped management endpoints)
  - `/api/v1/admin/hospitals/{id}/approve/`, `/api/v1/admin/hospitals/{id}/reject/`, `/api/v1/admin/users/`
- **HTTP Methods**: `GET` (read), `POST` (create/workflow action), `PATCH` (partial update), `PUT` (full update), `DELETE` (remove).
- **Standard Status Codes**: `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `500 Internal Server Error`.
- **Pagination Structure**:
  ```json
  {
    "count": 42,
    "next": "http://127.0.0.1:8000/api/v1/hospitals/?page=2",
    "previous": null,
    "results": []
  }
  ```
- **Error Response Structure** (via custom DRF exception handler):
  ```json
  {
    "success": false,
    "error": {
      "code": "validation_error",
      "message": "Invalid input data.",
      "details": {
        "rejection_reason": ["Rejection reason is required when rejecting."]
      }
    }
  }
  ```
- **Role Permissions Matrix**:
  - **Public / Patient**: `GET` on approved/active hospitals, doctors, departments, facilities, services, fees, diagnostics, scans; `POST` on `doctor-requests`.
  - **Hospital Admin**: Full CRUD on their own `hospital_id` resources; `POST` approve/reject on their hospital's `doctor-requests`; cannot modify `verification_status` or other hospitals.
  - **Platform Admin**: `GET`/manage all hospitals and users; `POST` approve/reject hospital registrations; deactivate records.

---

## 8. Authentication and Security

- **JWT Authentication**: Uses `djangorestframework-simplejwt` with short-lived access tokens and refresh tokens.
- **Password Hashing**: Handled exclusively by Django's built-in password hashers via `create_user()` and `set_password()`.
- **Role-Based Permissions & Isolation**:
  - Custom DRF permission classes (`IsHospitalAdmin`, `IsPlatformAdmin`, `IsAssignedHospitalAdmin`) enforce role checks on every protected endpoint.
  - Hospital-admin querysets are automatically filtered to `hospital_id = request.user.hospital_id` so one hospital can never view or modify another hospital's private/admin data.
  - Hospital admins are blocked from modifying `verification_status`, `verified_by`, `verified_at`, or `rejection_reason`.
- **Input Validation**: Enforced at serializer, model `clean()`, and MySQL constraint levels.
- **Secrets & Environment Variables**: `SECRET_KEY`, `DEBUG`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `CORS_ALLOWED_ORIGINS` are loaded from `.env` (never committed to Git).
- **CORS Configuration**: Configured via `django-cors-headers` to allow requests from the local Vite dev server (`http://localhost:5173`).
- **Sensitive Data Protection**: `User.password` is write-only; `DoctorRegistrationRequest` sensitive fields (`email`, `phone`, `license_number`) are restricted to authenticated `hospital_admin` (for their hospital) and `platform_admin`.

---

## 9. Development Workflow

During development, the frontend and backend run as two independent local processes:

- **Backend (Django + DRF)**: Runs on `http://127.0.0.1:8000` (API base: `http://127.0.0.1:8000/api/v1/`).
- **Frontend (React + Vite)**: Runs on `http://localhost:5173`.
- **Communication**: Frontend reads `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1` from `frontend/.env` and makes direct CORS-enabled HTTP requests to Django.
- **Database**: Local MySQL server running on `127.0.0.1:3306`.
- **Version Control**: Feature branches on Git/GitHub with `.env`, `node_modules/`, `venv/`, `__pycache__/`, and `media/` excluded via `.gitignore`.

---

## 10. Implementation Order (Dependency-Aware Roadmap)

1. **Backend Foundation**: Set up `backend/`, virtual environment, `.env`, MySQL connection, `config/settings.py`, `common/` utilities, and `accounts.User` (`AUTH_USER_MODEL`) **before** the first migration.
2. **Database Models & Initial Migrations**: Implement models in `accounts`, `hospitals`, and `doctors` with constraints, indexes, and `clean()` validation; run `makemigrations` and `migrate`.
3. **Backend Authentication & Permissions**: Configure JWT endpoints (`/auth/login/`, `/auth/register/`, `/auth/refresh/`, `/auth/me/`) and custom role/isolation permission classes.
4. **Backend API Modules**: Build serializers, filters, pagination, and viewsets for Public Discovery, Hospital Admin CRUD + atomic `DoctorRegistrationRequest` approval, and Platform Admin verification.
5. **Frontend Foundation & Design System**: Initialize Vite + React, install `react-router-dom`, `axios`, `lucide-react`, `leaflet`, and set up `src/styles/` tokens and `src/services/api.js`.
6. **Shared Layouts & Auth**: Build `PublicLayout`, `HospitalAdminLayout`, `PlatformAdminLayout`, `AuthContext`, `ProtectedRoute`, and Login/Register pages.
7. **Public Portal**: Build Home, Hospital Search & Filters, Leaflet/OpenStreetMap Map view, Hospital Detail tabs, Doctor Directory, and Doctor Join Request form.
8. **Hospital Admin Portal**: Build Hospital Dashboard, Profile & Image manager, CRUD screens (Doctors, Departments, Facilities, Services, Fees, Diagnostics, Scans), and Doctor Request review.
9. **Platform Admin Portal**: Build Platform Dashboard, Hospital Verification queue (Approve/Reject with reason), and User/Hospital management.
10. **Integration & Testing**: End-to-end API + UI integration testing, Django unit tests for constraints/permissions/transactions, and responsive UI polish.
