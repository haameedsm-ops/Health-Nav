import logging

from django.contrib import admin
from django.db import connection
from django.urls import include, path
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.doctors.views import DoctorRegistrationView

logger = logging.getLogger(__name__)


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except Exception:
            logger.exception("Health check database query failed.")
            return Response(
                {"status": "unhealthy"},
                status=503,
            )
        return Response({"status": "healthy", "database": "connected"})

urlpatterns = [
    path('admin/', admin.site.urls),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/auth/register/doctor/", DoctorRegistrationView.as_view(), name="doctor-register"),
    path("api/v1/doctors/", include("apps.doctors.urls")),
    path("api/v1/hospitals/", include("apps.hospitals.urls")),
    path("api/v1/hospitals/", include("apps.doctors.hospital_urls")),
    path("api/v1/public/hospitals/", include("apps.hospitals.public_urls")),
    path("api/v1/public/compare/", include("apps.hospitals.comparison_urls")),
    path("api/v1/public/doctors/", include("apps.doctors.public_urls")),
    path("api/v1/platform/hospitals/", include("apps.hospitals.platform_urls")),
    path("api/v1/platform/doctors/", include("apps.doctors.platform_urls")),
    path("api/v1/health/", HealthView.as_view(), name="health"),
]
