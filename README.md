# 🏥 HealthNav — Smart Hospital Navigation & Recommendation System

HealthNav is a full-stack web application designed to help users discover hospitals, explore doctors and medical departments, compare healthcare services and prices, and make informed healthcare decisions.

It also provides dedicated dashboards for hospital administrators, doctors, and platform administrators to manage healthcare information and workflows.

---

## 🎯 Project Objective

Finding the right hospital and understanding available medical services, facilities, and costs can be challenging.

HealthNav aims to simplify this process by bringing hospital discovery, doctor information, service details, and price comparison into a single platform.

---

## ✨ Features

### 👤 Patient / Public
- Search and discover hospitals.
- Browse doctors and medical departments.
- View hospital profiles, facilities, and available services.
- Explore diagnostic tests and scan information.
- Compare healthcare service prices across hospitals.
- Patient registration, login, and authentication.

### 🏥 Hospital Administrator
- Hospital dashboard.
- Manage hospital profile and information.
- Manage departments and facilities.
- Manage services and consultation fees.
- Manage diagnostic tests and pricing.
- View affiliated doctors.
- Review and manage doctor affiliation requests.

### 🩺 Doctor Portal
- Doctor registration and authentication.
- Doctor profile management.
- Hospital affiliation requests.
- View affiliation status and affiliated hospitals.

### 🛡️ Platform Administrator
- Platform dashboard.
- Hospital directory management.
- Review hospital registration and approval workflows.
- Administrative management of hospital verification.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript |
| Styling | Custom CSS |
| Backend | Python, Django |
| API | Django REST Framework |
| Database | MySQL |
| Authentication | JWT-based authentication |
| Routing | React Router |
| HTTP Client | Axios |
| Icons | Lucide React |
| Version Control | Git & GitHub |

---

## 🏗️ Architecture

```text
                 ┌─────────────────────────┐
                 │       React UI          │
                 │    (Vite Frontend)     │
                 └────────────┬────────────┘
                              │
                              │ Axios / REST API
                              ▼
                 ┌─────────────────────────┐
                 │      Django REST        │
                 │       Backend           │
                 │ Authentication, Logic, │
                 │ Permissions & APIs      │
                 └────────────┬────────────┘
                              │
                              ▼
                 ┌─────────────────────────┐
                 │        MySQL            │
                 │      Database           │
                 └─────────────────────────┘
```

---

## 📁 Project Structure

```text
Health-Nav/
│
├── backend/
│   ├── apps/
│   │   ├── accounts/
│   │   ├── doctors/
│   │   └── hospitals/
│   ├── common/
│   ├── config/
│   ├── manage.py
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   ├── auth/
│   │   ├── components/
│   │   ├── context/
│   │   ├── data/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   └── styles/
│   ├── package.json
│   └── vite.config.js
│
├── docs/
│   ├── architecture.md
│   ├── backend_architecture.md
│   ├── database_design.md
│   ├── api_reference.md
│   ├── project_blueprint.md
│   └── frontend_design_system.md
│
└── README.md
```

---

## ⚙️ Getting Started

### Prerequisites

Install the following before running HealthNav:

- Python 3.10+
- Node.js and npm
- MySQL 8+
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/haameedsm-ops/Health-Nav.git
cd Health-Nav
```

### 2. Backend Setup

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate it on Windows:

```powershell
.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Create your environment configuration using `.env.example` as a reference and configure your local MySQL database credentials.

Apply migrations:

```bash
python manage.py migrate
```

Start the backend:

```bash
python manage.py runserver
```

Backend development server:

```text
http://127.0.0.1:8000/
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Configure the frontend environment variables using `.env.example` if required.

Start the development server:

```bash
npm run dev
```

Frontend development server:

```text
http://localhost:5173/
```

---

## 🔐 Security

- Environment variables are used for sensitive configuration.
- Actual `.env` files are excluded from version control.
- Role-based access control is implemented for different user roles.
- API permissions enforce access restrictions.
- Passwords are handled through Django authentication mechanisms.
- Hospital-related data access is restricted according to user permissions.

**Never commit passwords, API keys, secret keys, or real user credentials.**

---

## 📚 Project Documentation

Detailed documentation is available in the [`docs/`](docs/) directory:

- [Project Blueprint](docs/project_blueprint.md)
- [Architecture](docs/architecture.md)
- [Backend Architecture](docs/backend_architecture.md)
- [Database Design](docs/database_design.md)
- [API Reference](docs/api_reference.md)
- [Frontend Design System](docs/frontend_design_system.md)

---

## 🚧 Project Status

HealthNav is currently under active development as an academic full-stack project.

Features are being developed, integrated, tested, and refined incrementally.

---

## 👨‍💻 Contributors

Developed as a collaborative Computer Science Engineering projectwith my team mates

Mohammed-irfanulla,
Madeeha-saif,
S-Umme-haani.

---

## 📄 License

This project is developed for educational and academic purposes.
