from django.urls import path

from .views import (
    ApproveDoctorRegistrationView,
    PlatformDoctorRegistrationDetailView,
    PlatformDoctorRegistrationsView,
    RejectDoctorRegistrationView,
)

urlpatterns = [
    path("registrations/", PlatformDoctorRegistrationsView.as_view(), name="platform-doctor-registrations"),
    path(
        "registrations/<int:doctor_id>/",
        PlatformDoctorRegistrationDetailView.as_view(),
        name="platform-doctor-registration-detail",
    ),
    path(
        "registrations/<int:doctor_id>/approve/",
        ApproveDoctorRegistrationView.as_view(),
        name="platform-doctor-approve",
    ),
    path(
        "registrations/<int:doctor_id>/reject/",
        RejectDoctorRegistrationView.as_view(),
        name="platform-doctor-reject",
    ),
]

