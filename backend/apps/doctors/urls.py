from django.urls import path

from .views import (
    CancelDoctorAffiliationView,
    DoctorAffiliationDetailView,
    DoctorAffiliationListCreateView,
    DoctorMeStatusView,
    DoctorMeView,
    DoctorVerificationDocumentListCreateView,
    DoctorVerificationSubmissionView,
)

urlpatterns = [
    path("me/", DoctorMeView.as_view(), name="doctor-me"),
    path("me/status/", DoctorMeStatusView.as_view(), name="doctor-me-status"),
    path("me/verification/", DoctorVerificationSubmissionView.as_view(), name="doctor-verification-submit"),
    path(
        "me/verification/documents/",
        DoctorVerificationDocumentListCreateView.as_view(),
        name="doctor-verification-documents",
    ),
    path("affiliations/", DoctorAffiliationListCreateView.as_view(), name="doctor-affiliations"),
    path(
        "affiliations/<int:affiliation_id>/cancel/",
        CancelDoctorAffiliationView.as_view(),
        name="doctor-affiliation-cancel",
    ),
    path(
        "affiliations/<int:affiliation_id>/",
        DoctorAffiliationDetailView.as_view(),
        name="doctor-affiliation-detail",
    ),
]
