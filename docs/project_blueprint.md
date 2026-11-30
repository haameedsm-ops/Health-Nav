# HealthNav - Project Blueprint

## 1. Project Overview

HealthNav is a web-based healthcare discovery and hospital management platform. It enables patients to discover hospitals, compare consultation fees and services, and view detailed institutional profiles, while providing hospitals and platform administrators with dedicated portals to maintain accurate, verified data.

## 2. Problem Statement

Patients often struggle to find suitable hospitals because information about hospital locations, departments, available facilities, doctors, consultation charges, diagnostic tests, and scan services is scattered across disconnected sources.

At the same time, hospitals lack a unified digital platform to manage and maintain their institutional information for public discovery.

## 3. Proposed Solution

HealthNav is a three-portal web application consisting of:

1. **Public / Patient Portal** - Searchable hospital directory, interactive map discovery, doctor and department browsing, and service/fee comparison without requiring an account.
2. **Hospital Management Portal** - Role-protected dashboard for hospital administrators to manage hospital profiles, images, doctors, departments, facilities, services, consultation fees, diagnostics, scans, and doctor registration requests.
3. **Platform Admin Portal** - Oversight portal for platform administrators to verify hospital registrations, manage user and hospital accounts, and deactivate outdated or inappropriate records.

## 4. Objectives

- Provide centralized, structured hospital information.
- Enable location-based hospital discovery on an interactive map.
- Allow users to compare consultation fees, diagnostic tests, and scan services.
- Display doctors, departments, facilities, and hospital services clearly.
- Provide hospitals with a dedicated management dashboard.
- Allow platform administrators to verify and manage registered hospitals.
- Deliver a responsive, user-friendly web application.
- Maintain reliable data through validation and role-based access control.

## 5. User Roles

### A. Public User / Patient

- Browse hospitals without creating an account.
- Search hospitals by name, location, department, or service.
- View hospital profiles, doctors, departments, facilities, diagnostics, and scans.
- Compare consultation fees.
- View hospitals on an interactive map.
- Filter and sort search results.

### B. Hospital Administrator

- Register their hospital and submit details for platform verification.
- Manage hospital profile information and images.
- Add, edit, and activate/deactivate doctors.
- Manage departments, facilities, and hospital services.
- Manage consultation fees, diagnostic tests, and scan services.
- Review, approve, or reject doctor registration requests.
- View hospital dashboard summary statistics.

### C. Platform Administrator

- View platform overview and summary statistics.
- Review hospital registration applications.
- Approve or reject hospital applications with review notes.
- Manage registered hospitals and user accounts.
- Deactivate inappropriate or outdated records.

## 6. Functional Modules

| Module | Core Capabilities |
| :--- | :--- |
| **Authentication & Authorization** | Login, registration, password management, role-based access control, protected routes |
| **Hospital Discovery** | Search by name/location, filter by department, facility, service, or fee, sort results, listing cards |
| **Hospital Profile** | Name, description, address, coordinates, images, departments, doctors, facilities, services, fees, diagnostics, scans |
| **Doctor Management** | Add/edit/deactivate doctors, specialty, qualification, experience, consultation info, department association |
| **Department Management** | Create/edit departments, descriptions, status, doctor assignment |
| **Facility Management** | Add/update hospital facilities, categories, descriptions, status |
| **Consultation Fee Management** | Define fee types, associate with doctors or departments, update and display fees |
| **Diagnostic Services** | Manage laboratory tests, categories, descriptions, pricing, status |
| **Scan Services** | Manage scan types (MRI, CT, X-Ray, etc.), descriptions, pricing, status |
| **Hospital Services** | Manage hospital-provided services, categories, descriptions, status |
| **Doctor Registration Requests** | Doctors submit requests to join a hospital; hospital admins review and approve/reject |
| **Location & Map** | Interactive map markers, location-based discovery, distance estimation, links to profiles |
| **Admin Management** | Hospital verification workflow, user/hospital status management, platform statistics |

## 7. Frontend Technology Stack

- **React** - Component-based user interface
- **Vite** - Fast development server and production bundler
- **JavaScript** - Core frontend language
- **React Router** - Client-side routing and protected routes
- **Axios** - HTTP client for communicating with REST APIs
- **CSS** - Custom responsive styling (with Lucide React icons)

## 8. Backend Technology Stack

- **Python** - Server-side programming language
- **Django** - Web framework, ORM, authentication, and validation
- **Django REST Framework** - RESTful API serialization, viewsets, and permissions

## 9. Database

- **MySQL** - Relational database for structured storage of all platform entities

## 10. Maps

- **Leaflet** - Interactive web mapping library
- **OpenStreetMap** - Open map tile provider

## 11. Application Architecture

```text
React UI (Vite) <--> Axios <--> Django REST API <--> Django Business Logic <--> MySQL
```

The React frontend communicates with Django REST APIs over HTTP/JSON using Axios. Django handles authentication, role-based permissions, input validation, business logic, and MySQL persistence via the Django ORM.

## 12. Proposed Database Entities and Relationships

Core MVP entities:

- **User** (`id`, `email`, `password`, `full_name`, `role`, `hospital_id`, `is_active`)
- **Hospital** (`id`, `name`, `description`, `address`, `city`, `state`, `postal_code`, `latitude`, `longitude`, `contact_phone`, `contact_email`, `verification_status`, `verified_by`, `is_active`)
- **HospitalImage** (`id`, `hospital_id`, `image`, `caption`, `is_primary`, `display_order`)
- **Department** (`id`, `hospital_id`, `name`, `description`, `is_active`)
- **Doctor** (`id`, `hospital_id`, `department_id`, `full_name`, `specialty`, `qualification`, `experience_years`, `consultation_info`, `is_active`)
- **Facility** (`id`, `hospital_id`, `category`, `name`, `description`, `status`)
- **HospitalService** (`id`, `hospital_id`, `category`, `name`, `description`, `status`)
- **ConsultationFee** (`id`, `hospital_id`, `doctor_id`, `department_id`, `fee_type`, `amount`, `is_active`)
- **DiagnosticTest** (`id`, `hospital_id`, `category`, `name`, `description`, `price`, `status`)
- **ScanService** (`id`, `hospital_id`, `scan_type`, `name`, `description`, `price`, `status`)
- **DoctorRegistrationRequest** (`id`, `hospital_id`, `department_id`, `full_name`, `email`, `phone`, `specialty`, `qualification`, `experience_years`, `license_number`, `status`, `reviewed_by`)

Key relationships:

- One `Hospital` has many `HospitalImage`, `Department`, `Doctor`, `Facility`, `HospitalService`, `DiagnosticTest`, `ScanService`, `ConsultationFee`, and `DoctorRegistrationRequest` records.
- One `Department` contains many `Doctor` records; in the MVP, each `Doctor` belongs to one `Hospital` and one primary `Department`.
- A `ConsultationFee` belongs to a `Hospital` and is associated with either a `Doctor` or a `Department` (mutually exclusive).
- A `User` with role `hospital_admin` is associated with one `Hospital`; `patient` and `platform_admin` users are not tied to a hospital.

## 13. Frontend Pages and Navigation

```text
/                             Home page (overview and search bar)
/search                       Hospital search, filters, sorting, and map/list view
/hospitals/:id                Hospital details (Overview, Doctors, Departments, Facilities, Services, Diagnostics, Scans, Map)
/doctors                      Doctor search and directory
/doctors/:id                  Doctor profile details
/departments                  Browse departments
/facilities                   Browse facility categories
/login                        User and admin login
/register                     Patient / Hospital Admin registration
/doctor-join-request           Submit a doctor registration request to a hospital
/hospital-admin/dashboard     Hospital admin overview and statistics
/hospital-admin/profile       Hospital profile and image management
/hospital-admin/doctors       Doctor CRUD and doctor request review
/hospital-admin/departments   Department CRUD
/hospital-admin/facilities    Facility CRUD
/hospital-admin/services      Hospital services, fees, diagnostics, and scans CRUD
/platform/dashboard           Platform admin overview and hospital activity
/platform/hospitals           Hospital directory and status management
/platform/hospital-approvals  Hospital application review and status changes
/admin/users                  Platform user management
```

Navigation is managed by **React Router**. Legacy `/admin/dashboard` and `/admin/hospitals` paths redirect to the `/platform/*` routes. The current Platform Admin UI uses fictional local demo data and does not implement authentication or role guards.

## 14. MVP Scope

- Relational database schema in MySQL mapped via Django ORM.
- Custom user model with role-based access (`patient`, `hospital_admin`, `platform_admin`).
- Public Portal: hospital search, filtering, sorting, Leaflet/OpenStreetMap view, hospital profiles, doctor directory, and fee comparison.
- Hospital Management Portal: profile and image management, CRUD for doctors, departments, facilities, services, consultation fees, diagnostic tests, scan services, and reviewing doctor registration requests.
- Platform Admin Portal: reviewing and approving/rejecting hospital registrations, managing hospitals and users, and viewing summary statistics.
- Responsive custom CSS UI without heavy third-party UI frameworks.

## 15. Future Enhancements

- Online appointment booking and slot scheduling.
- Patient reviews and ratings for hospitals and doctors.
- Multi-hospital affiliation for doctors.
- Live bed/ICU availability tracking.
- Email/SMS notifications for verification and registration updates.
- Search autocomplete and fuzzy matching.
- Advanced analytics and reporting dashboards.

## 16. Development Milestones

| Milestone | Duration | Deliverables |
| :--- | :--- | :--- |
| **M0 - Planning & Design** | 1 week | Project blueprint, database design, and ER diagram |
| **M1 - Backend Setup & Models** | 2 weeks | Django project setup, MySQL connection, custom User model, core models, and admin registration |
| **M2 - REST APIs & Auth** | 2 weeks | DRF serializers, viewsets, filtering, authentication, and role-based permissions |
| **M3 - Public Portal UI** | 3 weeks | Home, hospital search/filters, Leaflet map integration, hospital and doctor detail pages |
| **M4 - Hospital Admin Portal** | 3 weeks | Hospital dashboard, profile/images, CRUD screens, doctor request review |
| **M5 - Platform Admin Portal** | 1 week | Hospital verification workflow, user management, platform stats |
| **M6 - Testing & Polish** | 2 weeks | API unit tests, UI integration testing, validation checks, bug fixes |
| **M7 - Final Documentation** | 1 week | Setup guide, user manual, and final project report |

## 17. Quality Requirements

- **Usability**: Clean, responsive layout usable on desktop and mobile screens.
- **Performance**: Indexed search queries on MySQL so hospital discovery responses remain fast for typical regional datasets.
- **Security**: Password hashing via Django authentication, role-based permission checks on all mutating endpoints, and strict input validation.
- **Reliability**: Consistent JSON error responses and database integrity constraints (`PROTECT`, `CASCADE`, `CHECK`, `UNIQUE`).
- **Maintainability**: Modular Django apps, clear REST API conventions, and clean React component structure.

## 18. Project Boundaries and Exclusions

### In Scope

- Three-portal web application (Public, Hospital Admin, Platform Admin).
- MySQL database with Django ORM and Django REST Framework.
- React + Vite frontend with Leaflet and OpenStreetMap.
- Role-based authentication and institutional data management.

### Out of Scope

- Microservices architecture, Docker, or Kubernetes.
- AI/ML recommendation engines or chatbots.
- Appointment scheduling, payment gateways, or billing.
- Electronic health records (EHR) or patient medical histories.
- Native mobile applications (iOS/Android).
- Live real-time bed or ambulance tracking.

---

*Prepared for a third-year engineering mini-project; the scope balances functional depth with achievable delivery.*
