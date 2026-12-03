from django.urls import path

from .views import (
    ApproveDoctorRegistrationView,
    PlatformDoctorRegistrationDetailView,
    PlatformDoctorRegistrationsView,
    RejectDoctorRegistrationView,
    RequestDoctorInformationView,
    PlatformDoctorVerificationDocumentView,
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
    path(
        "registrations/<int:doctor_id>/request-information/",
        RequestDoctorInformationView.as_view(),
        name="platform-doctor-request-information",
    ),
    path(
        "registrations/<int:doctor_id>/documents/<int:document_id>/",
        PlatformDoctorVerificationDocumentView.as_view(),
        name="platform-doctor-verification-document",
    ),
]
