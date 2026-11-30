from django.urls import path

from .views import (
    CancelDoctorAffiliationView,
    DoctorAffiliationDetailView,
    DoctorAffiliationListCreateView,
    DoctorMeStatusView,
    DoctorMeView,
)

urlpatterns = [
    path("me/", DoctorMeView.as_view(), name="doctor-me"),
    path("me/status/", DoctorMeStatusView.as_view(), name="doctor-me-status"),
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
