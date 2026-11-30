# HealthNav - Database Design (MVP)

> **Current-schema notice:** Sections 2–4 below are retained as a historical proposal only. They describe entities and fields that are not in the current Django schema (including a single user role/hospital field, `HospitalImage`, standalone `Doctor`, `ConsultationFee`, `ScanService`, and `DoctorRegistrationRequest`). Do not use those sections to create or alter tables. Section 5 and the current Django models/migrations are authoritative.

## 1. Overview

This document defines the relational database schema for the **HealthNav** MVP using **MySQL** and **Django ORM**. The design prioritizes clarity, referential integrity, search performance, and an achievable scope for a third-year engineering mini-project.

All tables use `BIGINT AUTO_INCREMENT` primary keys (Django's `BigAutoField`) and include `created_at` and `updated_at` timestamps for auditing and sorting.

---

## 2. Historical entity proposal (not the current schema)

### 2.1 `User` (Custom Django User Model)

Replaces Django's default `User` model (`AUTH_USER_MODEL`) from project inception using `AbstractBaseUser` and `PermissionsMixin`. Email is used as the unique login identifier.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `email` | `VARCHAR(255)` | `EmailField` | UNIQUE, INDEX | No | - | Unique login email (**Sensitive**) |
| `password` | `VARCHAR(128)` | `CharField` | - | No | - | Hashed password (**Sensitive**) |
| `full_name` | `VARCHAR(150)` | `CharField` | - | No | - | User's full name |
| `phone` | `VARCHAR(20)` | `CharField` | - | Yes | `NULL` | Contact phone number (**Sensitive**) |
| `role` | `VARCHAR(20)` | `CharField` | INDEX | No | `'patient'` | `patient`, `hospital_admin`, `platform_admin` |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`SET_NULL`) | Yes | `NULL` | Associated hospital (for `hospital_admin` only) |
| `is_active` | `TINYINT(1)` | `BooleanField` | - | No | `True` | Account active flag |
| `is_staff` | `TINYINT(1)` | `BooleanField` | - | No | `False` | Django admin site access flag |
| `is_superuser` | `TINYINT(1)` | `BooleanField` | - | No | `False` | Django superuser flag |
| `last_login` | `DATETIME(6)` | `DateTimeField` | - | Yes | `NULL` | Last login timestamp |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Relationships & Implementation Considerations:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.SET_NULL`).
- **Create Before First Migration**: The custom `User` model must be defined and `AUTH_USER_MODEL` configured in `settings.py` **before** running the initial `makemigrations` and `migrate` commands. Changing `AUTH_USER_MODEL` after initial migrations is unsupported without resetting the database.
- **Password Hashing**: Passwords must always be set via `create_user()` / `set_password()`, using Django's built-in password hashers (PBKDF2/Argon2). Never store plaintext passwords.
- **Role & Hospital Validation**: `patient` and `platform_admin` users must have `hospital_id = NULL`. Only `hospital_admin` users may be linked to a `Hospital`.
- No duplicate authentication tables are created.

---

### 2.2 `Hospital`

Stores core institutional profile, geographic location, and platform verification metadata.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `name` | `VARCHAR(255)` | `CharField` | INDEX | No | - | Official hospital name |
| `description` | `TEXT` | `TextField` | - | No | `""` | Overview of the hospital |
| `contact_phone` | `VARCHAR(20)` | `CharField` | - | No | - | Primary hospital phone (**Sensitive**) |
| `contact_email` | `VARCHAR(255)` | `EmailField` | - | No | - | Official hospital email (**Sensitive**) |
| `website` | `VARCHAR(255)` | `URLField` | - | Yes | `NULL` | Optional hospital website |
| `address` | `VARCHAR(500)` | `CharField` | - | No | - | Street address |
| `city` | `VARCHAR(100)` | `CharField` | INDEX | No | - | City name |
| `state` | `VARCHAR(100)` | `CharField` | INDEX | No | - | State/province |
| `postal_code` | `VARCHAR(20)` | `CharField` | INDEX | No | - | Postal / PIN / ZIP code |
| `latitude` | `DECIMAL(9,6)` | `DecimalField` | INDEX (composite) | Yes | `NULL` | Map latitude (-90 to 90) |
| `longitude` | `DECIMAL(9,6)` | `DecimalField` | INDEX (composite) | Yes | `NULL` | Map longitude (-180 to 180) |
| `verification_status` | `VARCHAR(20)` | `CharField` | INDEX | No | `'pending'` | `pending`, `approved`, `rejected` |
| `submitted_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Registration submission time |
| `verified_by_id` | `BIGINT` | `ForeignKey(User)` | FK (`SET_NULL`) | Yes | `NULL` | Platform admin who reviewed it |
| `verified_at` | `DATETIME(6)` | `DateTimeField` | - | Yes | `NULL` | Timestamp of approval/rejection |
| `rejection_reason` | `TEXT` | `TextField` | - | Yes | `NULL` | Required if `verification_status = 'rejected'` |
| `is_active` | `TINYINT(1)` | `BooleanField` | INDEX | No | `True` | Soft-deactivation flag |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Relationships & Rules:**
- `verified_by_id` -> `User.id` (`on_delete=models.SET_NULL`).
- Public discovery queries filter on `verification_status='approved'` and `is_active=True`.
- **Rejection Validation**: If `verification_status == 'rejected'`, `rejection_reason` must be non-empty.
- **Verification Security**: Hospital administrators cannot modify `verification_status`, `verified_by`, `verified_at`, or `rejection_reason`. Only `platform_admin` users can perform verification.

---

### 2.3 `HospitalImage`

Supports multiple images per hospital stored via Django's `ImageField` (media storage path in DB, no binary `BLOB`s in MySQL).

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), INDEX | No | - | Owning hospital |
| `image` | `VARCHAR(255)` | `ImageField` | - | No | - | Path to image in media storage |
| `caption` | `VARCHAR(255)` | `CharField` | - | Yes | `NULL` | Optional image description |
| `is_primary` | `TINYINT(1)` | `BooleanField` | - | No | `False` | Marks cover/thumbnail image (max 1 per hospital) |
| `display_order` | `INT UNSIGNED` | `PositiveIntegerField` | - | No | `0` | Ordering in hospital gallery |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Relationships & Primary Image Constraint:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- **Single Primary Image Per Hospital**: Only one `HospitalImage` per `hospital_id` may have `is_primary=True`. Because MySQL 8 does not support partial unique indexes directly, this is enforced in `HospitalImage.save()` (and the DRF serializer) inside `transaction.atomic()`: when saving an image with `is_primary=True`, any existing primary image for the same hospital is automatically updated to `is_primary=False` before saving.

---

### 2.4 `Department`

Medical departments offered by a specific hospital.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), UNIQUE* | No | - | Owning hospital |
| `name` | `VARCHAR(150)` | `CharField` | INDEX, UNIQUE* | No | - | Department name (e.g., Cardiology) |
| `description` | `TEXT` | `TextField` | - | No | `""` | Department overview |
| `is_active` | `TINYINT(1)` | `BooleanField` | - | No | `True` | Active status |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Constraints & Relationships:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `*UNIQUE` constraint on `(hospital_id, name)`: department names must be unique within a hospital, not globally.

---

### 2.5 `Doctor`

Doctors affiliated with a hospital and a primary department in the MVP.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), INDEX | No | - | Hospital where the doctor practices |
| `department_id` | `BIGINT` | `ForeignKey(Department)` | FK (`PROTECT`), INDEX | No | - | Primary department (must belong to same hospital) |
| `full_name` | `VARCHAR(150)` | `CharField` | INDEX | No | - | Doctor's full name |
| `specialty` | `VARCHAR(150)` | `CharField` | INDEX | No | - | Medical specialization |
| `qualification` | `VARCHAR(255)` | `CharField` | - | No | - | Degrees / credentials (e.g., MBBS, MD) |
| `experience_years` | `INT UNSIGNED` | `PositiveIntegerField` | - | No | `0` | Years of clinical experience |
| `consultation_info` | `TEXT` | `TextField` | - | No | `""` | Consultation schedule/notes (static text) |
| `is_active` | `TINYINT(1)` | `BooleanField` | INDEX | No | `True` | Active status |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Relationships & Validation:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `department_id` -> `Department.id` (`on_delete=models.PROTECT`) to prevent accidental deletion of a department that still has assigned doctors.
- **Same-Hospital Department Validation**: A doctor must belong to a department within the same hospital (`doctor.department.hospital_id == doctor.hospital_id`). Enforced in `Doctor.clean()` and `DoctorSerializer.validate()`.

---

### 2.6 `Facility`

Physical infrastructure and amenities available at a hospital (e.g., ICU, Emergency, Pharmacy, Blood Bank).

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), UNIQUE* | No | - | Owning hospital |
| `category` | `VARCHAR(100)` | `CharField` | INDEX | No | - | Facility category (e.g., Critical Care, Emergency) |
| `name` | `VARCHAR(150)` | `CharField` | INDEX, UNIQUE* | No | - | Facility name |
| `description` | `TEXT` | `TextField` | - | No | `""` | Details about the facility |
| `status` | `VARCHAR(20)` | `CharField` | - | No | `'available'` | `available`, `unavailable`, `maintenance` (administrative status, not live bed count) |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Constraints & Relationships:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `*UNIQUE` constraint on `(hospital_id, name)`.
- Status reflects whether the hospital offers/maintains the facility, not real-time live capacity.

---

### 2.7 `HospitalService`

General healthcare and support services provided by a hospital (e.g., 24/7 Trauma Care, Physiotherapy, Teleconsultation).

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), UNIQUE* | No | - | Owning hospital |
| `category` | `VARCHAR(100)` | `CharField` | INDEX | No | - | Service category |
| `name` | `VARCHAR(150)` | `CharField` | INDEX, UNIQUE* | No | - | Service name |
| `description` | `TEXT` | `TextField` | - | No | `""` | Service details |
| `status` | `VARCHAR(20)` | `CharField` | - | No | `'available'` | `available`, `unavailable` |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Constraints & Relationships:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `*UNIQUE` constraint on `(hospital_id, name)`.

---

### 2.8 `ConsultationFee`

Stores consultation fee records for a hospital, linked exclusively to **either** a `Doctor` **or** a `Department`.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), INDEX | No | - | Owning hospital |
| `doctor_id` | `BIGINT` | `ForeignKey(Doctor)` | FK (`CASCADE`), INDEX | Yes | `NULL` | Target doctor (mutually exclusive with `department_id`) |
| `department_id` | `BIGINT` | `ForeignKey(Department)` | FK (`CASCADE`), INDEX | Yes | `NULL` | Target department (mutually exclusive with `doctor_id`) |
| `fee_type` | `VARCHAR(100)` | `CharField` | - | No | `'General'` | E.g., General, Follow-up, Specialist, Emergency |
| `amount` | `DECIMAL(10,2)` | `DecimalField` | CHECK (`>= 0`), INDEX | No | - | Consultation fee amount (non-negative) |
| `currency` | `VARCHAR(3)` | `CharField` | - | No | `'INR'` | ISO 4217 currency code |
| `is_active` | `TINYINT(1)` | `BooleanField` | - | No | `True` | Active status |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Relationships & Validation Requirements:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `doctor_id` -> `Doctor.id` (`on_delete=models.CASCADE`).
- `department_id` -> `Department.id` (`on_delete=models.CASCADE`).
- **Mutual Exclusivity (XOR)**: A fee must belong to **exactly one** `Doctor` OR **one** `Department`, never both and never neither.
- **Hospital Consistency**: If `doctor_id` is set, `doctor.hospital_id` must equal `hospital_id`. If `department_id` is set, `department.hospital_id` must equal `hospital_id`.
- **Non-Negative Amount**: `amount >= 0` enforced via `MinValueValidator(0)` and a database `CheckConstraint`.
- **Enforcement Layers**:
  1. **Database Level**: Django `CheckConstraint` enforcing `(doctor_id IS NOT NULL AND department_id IS NULL) OR (doctor_id IS NULL AND department_id IS NOT NULL)` and `amount >= 0`.
  2. **Model Level**: `ConsultationFee.clean()` validates the XOR rule, hospital consistency, and non-negative amount.
  3. **API Level**: `ConsultationFeeSerializer.validate()` enforces the same rules before persistence.

---

### 2.9 `DiagnosticTest`

Laboratory and pathology tests offered by a hospital.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), UNIQUE* | No | - | Owning hospital |
| `category` | `VARCHAR(100)` | `CharField` | INDEX | No | - | E.g., Pathology, Biochemistry, Microbiology |
| `name` | `VARCHAR(150)` | `CharField` | INDEX, UNIQUE* | No | - | Test name (e.g., Complete Blood Count) |
| `description` | `TEXT` | `TextField` | - | No | `""` | Test preparation and details |
| `price` | `DECIMAL(10,2)` | `DecimalField` | CHECK (`>= 0`) | No | - | Test price (non-negative) |
| `status` | `VARCHAR(20)` | `CharField` | - | No | `'available'` | `available`, `unavailable` |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Constraints & Relationships:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `*UNIQUE` constraint on `(hospital_id, name)`.

---

### 2.10 `ScanService`

Imaging and radiology scan services offered by a hospital.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), UNIQUE* | No | - | Owning hospital |
| `scan_type` | `VARCHAR(100)` | `CharField` | INDEX | No | - | E.g., MRI, CT, X-Ray, Ultrasound |
| `name` | `VARCHAR(150)` | `CharField` | INDEX, UNIQUE* | No | - | Specific scan name (e.g., Brain MRI) |
| `description` | `TEXT` | `TextField` | - | No | `""` | Scan details and notes |
| `price` | `DECIMAL(10,2)` | `DecimalField` | CHECK (`>= 0`) | No | - | Scan price (non-negative) |
| `status` | `VARCHAR(20)` | `CharField` | - | No | `'available'` | `available`, `unavailable` |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Constraints & Relationships:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `*UNIQUE` constraint on `(hospital_id, name)`.

---

### 2.11 `DoctorRegistrationRequest`

Structured application submitted by a doctor requesting to join a specific hospital. Reviewed by the hospital's administrator.

| Field Name | MySQL Type | Django Field | Key / Constraint | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | `BigAutoField` | PK | No | Auto | Primary key |
| `hospital_id` | `BIGINT` | `ForeignKey(Hospital)` | FK (`CASCADE`), INDEX | No | - | Target hospital |
| `department_id` | `BIGINT` | `ForeignKey(Department)` | FK (`SET_NULL`) | Yes | `NULL` | Requested department (must belong to `hospital_id`) |
| `full_name` | `VARCHAR(150)` | `CharField` | - | No | - | Applicant doctor's name |
| `email` | `VARCHAR(255)` | `EmailField` | INDEX | No | - | Applicant email (**Sensitive**) |
| `phone` | `VARCHAR(20)` | `CharField` | - | No | - | Applicant phone (**Sensitive**) |
| `specialty` | `VARCHAR(150)` | `CharField` | - | No | - | Medical specialty |
| `qualification` | `VARCHAR(255)` | `CharField` | - | No | - | Academic/clinical qualifications |
| `experience_years` | `INT UNSIGNED` | `PositiveIntegerField` | - | No | `0` | Years of experience |
| `license_number` | `VARCHAR(100)` | `CharField` | - | No | - | Medical registration/license ID (**Sensitive**) |
| `notes` | `TEXT` | `TextField` | - | No | `""` | Additional applicant message |
| `status` | `VARCHAR(20)` | `CharField` | INDEX | No | `'pending'` | `pending`, `approved`, `rejected` |
| `submitted_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Submission timestamp |
| `reviewed_at` | `DATETIME(6)` | `DateTimeField` | - | Yes | `NULL` | Review timestamp |
| `reviewed_by_id` | `BIGINT` | `ForeignKey(User)` | FK (`SET_NULL`) | Yes | `NULL` | Hospital admin who reviewed |
| `rejection_reason` | `TEXT` | `TextField` | - | Yes | `NULL` | Required if `status = 'rejected'` |
| `created_at` | `DATETIME(6)` | `DateTimeField` | `auto_now_add=True` | No | Current TS | Record creation timestamp |
| `updated_at` | `DATETIME(6)` | `DateTimeField` | `auto_now=True` | No | Current TS | Last update timestamp |

**Relationships, Validation & Atomic Approval Workflow:**
- `hospital_id` -> `Hospital.id` (`on_delete=models.CASCADE`).
- `department_id` -> `Department.id` (`on_delete=models.SET_NULL`).
- `reviewed_by_id` -> `User.id` (`on_delete=models.SET_NULL`).
- **Department Validation**: If `department_id` is provided, `department.hospital_id` must equal `hospital_id`.
- **Duplicate Pending Prevention**: Before creating a new request, the backend checks that no `pending` request already exists for the same `hospital_id` with the same `email` or `license_number`.
- **Rejection Validation**: If `status == 'rejected'`, `rejection_reason` must be non-empty.
- **Atomic Approval Workflow**: When a hospital administrator approves a request:
  1. Execute inside `with transaction.atomic():`.
  2. Verify the request is still in `'pending'` status and has a valid `department` belonging to the target `hospital`.
  3. Create the new `Doctor` record using the request's structured fields (`hospital`, `department`, `full_name`, `specialty`, `qualification`, `experience_years`).
  4. Update the request's `status = 'approved'`, `reviewed_by = request.user`, and `reviewed_at = timezone.now()`.
  5. If any step raises an exception or validation error, the database transaction rolls back all changes automatically so no orphaned `Doctor` record or partially updated request is persisted.

---

## 3. Historical entity-relationship proposal (not the current schema)

```mermaid
erDiagram
    HOSPITAL ||--o{ USER : "managed_by"
    USER ||--o{ HOSPITAL : "verifies"
    HOSPITAL ||--o{ HOSPITAL_IMAGE : "has"
    HOSPITAL ||--o{ DEPARTMENT : "contains"
    HOSPITAL ||--o{ DOCTOR : "employs"
    DEPARTMENT ||--o{ DOCTOR : "groups"
    HOSPITAL ||--o{ FACILITY : "provides"
    HOSPITAL ||--o{ HOSPITAL_SERVICE : "offers"
    HOSPITAL ||--o{ DIAGNOSTIC_TEST : "offers"
    HOSPITAL ||--o{ SCAN_SERVICE : "offers"
    HOSPITAL ||--o{ CONSULTATION_FEE : "defines"
    DOCTOR ||--o{ CONSULTATION_FEE : "charged_for"
    DEPARTMENT ||--o{ CONSULTATION_FEE : "charged_for"
    HOSPITAL ||--o{ DOCTOR_REGISTRATION_REQUEST : "receives"
    DEPARTMENT ||--o{ DOCTOR_REGISTRATION_REQUEST : "requested_for"
    USER ||--o{ DOCTOR_REGISTRATION_REQUEST : "reviews"

    USER {
        bigint id PK
        string email UK
        string password
        string full_name
        string phone
        string role
        bigint hospital_id FK
        boolean is_active
    }

    HOSPITAL {
        bigint id PK
        string name
        string city
        string state
        decimal latitude
        decimal longitude
        string verification_status
        bigint verified_by_id FK
        boolean is_active
    }

    HOSPITAL_IMAGE {
        bigint id PK
        bigint hospital_id FK
        string image
        boolean is_primary
        int display_order
    }

    DEPARTMENT {
        bigint id PK
        bigint hospital_id FK
        string name
        boolean is_active
    }

    DOCTOR {
        bigint id PK
        bigint hospital_id FK
        bigint department_id FK
        string full_name
        string specialty
        string qualification
        int experience_years
        boolean is_active
    }

    FACILITY {
        bigint id PK
        bigint hospital_id FK
        string category
        string name
        string status
    }

    HOSPITAL_SERVICE {
        bigint id PK
        bigint hospital_id FK
        string category
        string name
        string status
    }

    CONSULTATION_FEE {
        bigint id PK
        bigint hospital_id FK
        bigint doctor_id FK
        bigint department_id FK
        string fee_type
        decimal amount
        boolean is_active
    }

    DIAGNOSTIC_TEST {
        bigint id PK
        bigint hospital_id FK
        string category
        string name
        decimal price
        string status
    }

    SCAN_SERVICE {
        bigint id PK
        bigint hospital_id FK
        string scan_type
        string name
        decimal price
        string status
    }

    DOCTOR_REGISTRATION_REQUEST {
        bigint id PK
        bigint hospital_id FK
        bigint department_id FK
        string full_name
        string email
        string license_number
        string status
        bigint reviewed_by_id FK
    }
```

---

## 4. Historical database design proposal (not the current schema)

### 4.1 Why Each Relationship Was Selected
- **Single-Table Custom `User` with `role` and nullable `hospital_id`**: Keeps authentication unified without duplicating credentials across separate Patient, HospitalAdmin, and PlatformAdmin tables. `SET_NULL` ensures admin accounts are not accidentally destroyed if a hospital record is removed.
- **Verification Fields Directly on `Hospital`**: Avoids a redundant `HospitalRegistration` table in the MVP while cleanly tracking `verification_status`, `verified_by`, `verified_at`, and `rejection_reason`.
- **1-to-Many `Hospital` -> `Doctor` and `Department` -> `Doctor`**: In the MVP, a doctor belongs to one hospital and one primary department. `on_delete=PROTECT` on `Doctor.department` prevents deleting a department that still has active doctors assigned.
- **Separate `HospitalImage` Table**: Allows multiple gallery images per hospital and stores only file paths (`ImageField`) rather than binary blobs in MySQL.
- **Dedicated `ConsultationFee` with `doctor` XOR `department`**: Supports both doctor-specific fees and department-level standard fees without creating separate fee tables.
- **Structured `DoctorRegistrationRequest`**: Replaces unstructured JSON with typed, queryable, and validatable columns (`email`, `license_number`, `qualification`, `status`, `reviewed_by`).

### 4.2 Indexing Strategy
Indexes are placed on foreign keys (automatic in MySQL/InnoDB) and fields frequently used in search, filtering, and map queries:
- `User`: `email` (unique), `role`.
- `Hospital`: `name`, `city`, `state`, `postal_code`, `verification_status`, `is_active`, and composite index `(latitude, longitude)` for bounding-box map queries.
- `Department`: `name`, composite unique `(hospital_id, name)`.
- `Doctor`: `full_name`, `specialty`, `is_active`.
- `Facility` / `HospitalService`: `category`, `name`.
- `DiagnosticTest`: `category`, `name`.
- `ScanService`: `scan_type`, `name`.
- `ConsultationFee`: `amount`.
- `DoctorRegistrationRequest`: `status`, `email`.

### 4.3 Unique Constraints
- `User.email`: Globally unique across the platform.
- `Department(hospital_id, name)`: Unique department name per hospital.
- `Facility(hospital_id, name)`: Prevents duplicate facility entries within the same hospital.
- `HospitalService(hospital_id, name)`: Prevents duplicate service entries within the same hospital.
- `DiagnosticTest(hospital_id, name)`: Prevents duplicate test names within the same hospital.
- `ScanService(hospital_id, name)`: Prevents duplicate scan names within the same hospital.

### 4.4 Validation Rules
- **Doctor-Department Consistency**: `Doctor.department.hospital_id == Doctor.hospital_id` (enforced in model `clean()` and DRF serializer).
- **ConsultationFee XOR & Consistency**: Enforced via MySQL `CheckConstraint`, Django `Model.clean()`, and DRF `Serializer.validate()`. Ensures `doctor` XOR `department`, both belong to `ConsultationFee.hospital`, and `amount >= 0`.
- **DoctorRegistrationRequest Rules**:
  - Requested `department` (if provided) must belong to the target `hospital`.
  - Duplicate `pending` requests for the same `(hospital, email)` or `(hospital, license_number)` are rejected.
  - Approval runs inside `transaction.atomic()` to create the `Doctor` and update the request atomically.
- **HospitalImage Primary Uniqueness**: At most one `HospitalImage` per hospital has `is_primary=True`, enforced atomically in `save()` / serializer.
- **Rejection Reason**: Required (non-empty) whenever `Hospital.verification_status == 'rejected'` or `DoctorRegistrationRequest.status == 'rejected'`.
- **User Role & Hospital Association**: `platform_admin` and `patient` cannot be linked to a `hospital`; `hospital_admin` manages only their assigned `hospital`.
- **Non-Negative Pricing & Experience**: `amount >= 0`, `price >= 0`, `experience_years >= 0`.
- **Geographic Coordinates**: `latitude` within `[-90, 90]`, `longitude` within `[-180, 180]`.

### 4.5 Role Security & Access Control
- **Patient / Public User**: Can browse approved, active hospitals and their public listings (`Doctor`, `Department`, `Facility`, `HospitalService`, `ConsultationFee`, `DiagnosticTest`, `ScanService`, `HospitalImage`); cannot create, update, or delete any hospital records.
- **Hospital Administrator**:
  - Can manage only the `Hospital` matching `user.hospital_id` and its child records.
  - **Cannot** modify `Hospital.verification_status`, `Hospital.verified_by`, `Hospital.verified_at`, or `Hospital.rejection_reason` (enforced via DRF `read_only_fields` and permission classes).
  - **Cannot** approve their own hospital's verification.
- **Platform Administrator**:
  - Solely responsible for reviewing hospital registrations (`pending` -> `approved` / `rejected`), recording `verified_by` and `verified_at`, and managing platform-wide hospital and user `is_active` statuses.

### 4.6 Sensitive Data Identification
- `User.password` (stored as salted hash via Django's password hasher; never returned in API responses).
- `User.email`, `User.phone`.
- `Hospital.contact_email`, `Hospital.contact_phone`.
- `DoctorRegistrationRequest.email`, `DoctorRegistrationRequest.phone`, `DoctorRegistrationRequest.license_number` (visible only to the relevant Hospital Admin and Platform Admin, never exposed publicly).

### 4.7 Postponed to Future Versions
- **Many-to-Many Doctor-Hospital & Doctor-Department** (for visiting consultants across multiple hospitals).
- **Appointment & Slot Scheduling Tables** (`Appointment`, `TimeSlot`).
- **Payment & Billing Tables** (`PaymentTransaction`, `Invoice`).
- **Patient Reviews & Ratings** (`Review`).
- **Real-Time Bed/Facility Telemetry** (live ICU/bed count tracking).
- **Audit Log Table** (detailed change history beyond `created_at`/`updated_at`).

## 5. Current Django implementation (Milestones 6.2–6.7)

This section supersedes conflicting legacy proposals in the earlier entity tables and ER diagram. The authoritative schema is the Django models and applied migrations. In particular, this project does not use a single `User.role`/`hospital_id` pair, a standalone `Doctor` table with copied contact information, or the older `DoctorRegistrationRequest` entity.

### 5.1 Accounts and hospital verification

- `accounts.User` is the email-authenticated custom user. `accounts.UserRole` stores independently revocable roles (`patient`, `doctor`, `platform_admin`) with a MySQL-compatible generated active key that prevents duplicate active grants while preserving history.
- `hospitals.HospitalAdminMembership` is the tenant association. It stores user, hospital and membership status; generated-key uniqueness permits historical revoked memberships.
- `hospitals.Hospital.status` is the verification source of truth (`pending`, `approved`, `rejected`, `suspended`). `HospitalStatusEvent` records submissions and platform status transitions.
- Hospital registration creates the pending hospital, active membership and initial status event in one transaction. Only Platform Admins can approve, reject, suspend or reinstate a hospital.

### 5.2 Hospital directory and price records

The following timestamped models belong to one hospital and are stored in the `hospitals` app:

- `Department`: unique case-normalized name within a hospital, description, optional `head_of_department` user and active flag. The nominated user must be a verified doctor with an active approved affiliation to the same hospital.
- `Facility`: name, category, description, availability (`available`, `unavailable`, `maintenance`), optional opening/closing times and non-negative charges.
- `HospitalService`: optional same-hospital department, name, category, optional non-negative `Decimal` price, currency (INR default), availability and active flag. Duplicate normalized service names within a hospital are rejected.
- `DiagnosticTest`: optional same-hospital department, name, optional per-hospital code, category, non-negative `Decimal` price, currency (INR default), optional positive estimated turnaround minutes, availability and active flag.

The department, facility and service normalized-name keys are stored generated columns and have unconditional MySQL-compatible unique constraints. Diagnostic codes are unique per hospital when supplied; blank codes are normalized to `NULL`. Prices use `DecimalField`, database check constraints and serializer validation. DELETE requests soft-deactivate records; foreign-key dependencies use `PROTECT` where deleting a department would orphan a listing.

Department, service and diagnostic department relationships are validated against the owning hospital. API writes require an active hospital membership or Platform Admin access to an approved hospital. Public directory queries include active records only and require an approved hospital; unavailable services/tests/facilities are not listed publicly.

Price comparisons are read-only queryset views over current `HospitalService` and `DiagnosticTest` rows. They do not persist comparison snapshots and only include priced, active, available records of approved hospitals.

### 5.3 Doctor identity, verification and affiliations

- `doctors.DoctorProfile` is one-to-one with `accounts.User` and stores professional display name, qualifications, specialization, experience, optional registration/license number, biography, languages, optional consultation fee, currency, active flag and verification state.
- Doctor registration creates a new user, grants only the doctor role through the registration-specific role path, creates a pending profile and appends a verification event in one transaction. Existing accounts cannot self-grant doctor or Platform Admin roles through this endpoint.
- `DoctorVerificationEvent` records Platform Admin decisions. Only pending profiles can be approved/rejected; rejection requires a reason.
- `DoctorHospitalAffiliation` links a profile to a hospital and optional same-hospital department. Pending/approved duplicates are prevented by a MySQL-compatible generated active key; rejected/revoked history is retained. `DoctorAffiliationEvent` records requests, decisions and doctor cancellation.
- Doctors may read/update only allowed fields on their own profile and can request/cancel their pending affiliations. An active hospital administrator can review requests only for their approved hospital; self-review is rejected. Platform Admins can manage approved-hospital directory data and verify doctors.
- Public doctor serialization excludes account email/phone, password/token, registration number and review metadata. Visibility requires an active verified doctor, an active approved affiliation and an approved hospital.

An optional `DoctorProfile.consultation_fee` is a doctor-level display value; hospital-specific consultation prices remain represented by `HospitalService` rows. Neither value creates a booking or payment obligation.

### 5.4 Migration history

- `hospitals.0004_department_diagnostictest_facility_hospitalservice_and_more` creates the directory and price tables/constraints.
- `doctors.0001_initial` creates doctor profiles, verification history, affiliations and affiliation history; it depends on the hospital directory migration and the configured custom user model.
- Both are additive migrations. Back up the configured `healthnav_backend` database and review `python manage.py migrate --plan` before applying them. Do not point this project at or modify the separate legacy `healthnav` database.
