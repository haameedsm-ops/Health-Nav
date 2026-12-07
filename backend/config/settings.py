import os
from datetime import timedelta
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEBUG = os.getenv("DJANGO_DEBUG", "false").lower() == "true"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "").strip()
if not SECRET_KEY or SECRET_KEY.startswith("replace-with-") or SECRET_KEY == "django-insecure-development-only-change-me":
    raise ImproperlyConfigured("Set DJANGO_SECRET_KEY to a non-placeholder secret in backend/.env.")
ALLOWED_HOSTS = [host.strip() for host in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if host.strip()]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "django_filters",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "apps.accounts.apps.AccountsConfig",
    "apps.hospitals.apps.HospitalsConfig",
    "apps.doctors.apps.DoctorsConfig",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.mysql",
        "NAME": os.getenv("MYSQL_DATABASE", "healthnav_backend"),
        "USER": os.getenv("MYSQL_USER", "root"),
        "PASSWORD": os.getenv("MYSQL_PASSWORD", ""),
        "HOST": os.getenv("MYSQL_HOST", "127.0.0.1"),
        "PORT": os.getenv("MYSQL_PORT", "3306"),
        "OPTIONS": {
            "charset": "utf8mb4",
            "init_command": "SET sql_mode='STRICT_TRANS_TABLES'",
        },
    }
}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = os.getenv("DJANGO_TIME_ZONE", "Asia/Kolkata")
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
PRIVATE_VERIFICATION_STORAGE_ROOT = Path(
    os.getenv(
        "PRIVATE_VERIFICATION_STORAGE_ROOT",
        str(BASE_DIR / "private_verification_documents"),
    )
).resolve()
if (
    PRIVATE_VERIFICATION_STORAGE_ROOT == MEDIA_ROOT.resolve()
    or MEDIA_ROOT.resolve() in PRIVATE_VERIFICATION_STORAGE_ROOT.parents
    or PRIVATE_VERIFICATION_STORAGE_ROOT in MEDIA_ROOT.resolve().parents
    or PRIVATE_VERIFICATION_STORAGE_ROOT == STATIC_ROOT.resolve()
    or STATIC_ROOT.resolve() in PRIVATE_VERIFICATION_STORAGE_ROOT.parents
    or PRIVATE_VERIFICATION_STORAGE_ROOT in STATIC_ROOT.resolve().parents
):
    raise ImproperlyConfigured(
        "Private verification documents must be stored outside MEDIA_ROOT and STATIC_ROOT."
    )
if not DEBUG and (
    PRIVATE_VERIFICATION_STORAGE_ROOT == BASE_DIR
    or BASE_DIR in PRIVATE_VERIFICATION_STORAGE_ROOT.parents
):
    raise ImproperlyConfigured(
        "Set PRIVATE_VERIFICATION_STORAGE_ROOT to a private path outside the application directory."
    )

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    "DEFAULT_PAGINATION_CLASS": "common.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "common.exceptions.healthnav_exception_handler",
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "DEFAULT_THROTTLE_RATES": {
        "password_reset_request": os.getenv("PASSWORD_RESET_REQUEST_RATE", "5/hour"),
    },
}

EMAIL_BACKEND = os.getenv(
    "EMAIL_BACKEND",
    "django.core.mail.backends.console.EmailBackend",
)
EMAIL_HOST = os.getenv("EMAIL_HOST", "")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS", "true").lower() == "true"
EMAIL_USE_SSL = os.getenv("EMAIL_USE_SSL", "false").lower() == "true"
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "HealthNav <no-reply@healthnav.local>")
PASSWORD_RESET_TOKEN_LIFETIME_MINUTES = int(
    os.getenv("PASSWORD_RESET_TOKEN_LIFETIME_MINUTES", "30")
)
ACCOUNT_ACTIVATION_TOKEN_LIFETIME_MINUTES = int(
    os.getenv("ACCOUNT_ACTIVATION_TOKEN_LIFETIME_MINUTES", "1440")
)
ACCOUNT_ACTIVATION_RESEND_COOLDOWN_SECONDS = int(
    os.getenv("ACCOUNT_ACTIVATION_RESEND_COOLDOWN_SECONDS", "300")
)
PASSWORD_RESET_FRONTEND_URL = os.getenv(
    "PASSWORD_RESET_FRONTEND_URL",
    "http://localhost:5173",
).rstrip("/")

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(os.getenv("JWT_ACCESS_MINUTES", "15"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(os.getenv("JWT_REFRESH_DAYS", "7"))),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

REFRESH_COOKIE_NAME = "healthnav_refresh"
CSRF_COOKIE_NAME = "healthnav_csrf"
REFRESH_COOKIE_SECURE = os.getenv(
    "REFRESH_COOKIE_SECURE",
    "false" if DEBUG else "true",
).lower() == "true"
if not DEBUG and not REFRESH_COOKIE_SECURE:
    raise ImproperlyConfigured("Set REFRESH_COOKIE_SECURE=true when DJANGO_DEBUG is false.")
REFRESH_COOKIE_SAMESITE = os.getenv("REFRESH_COOKIE_SAMESITE", "Lax")
CSRF_COOKIE_SECURE = REFRESH_COOKIE_SECURE
SESSION_COOKIE_SECURE = not DEBUG
