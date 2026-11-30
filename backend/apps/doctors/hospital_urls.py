from django.urls import path

from .views import (
    ApproveHospitalDoctorRequestView,
    HospitalDoctorRequestDetailView,
    HospitalDoctorRequestsView,
    HospitalDoctorsView,
    RejectHospitalDoctorRequestView,
)

urlpatterns = [
    path("<int:hospital_id>/doctor-requests/", HospitalDoctorRequestsView.as_view(), name="hospital-doctor-requests"),
    path(
        "<int:hospital_id>/doctor-requests/<int:request_id>/",
        HospitalDoctorRequestDetailView.as_view(),
        name="hospital-doctor-request-detail",
    ),
    path(
        "<int:hospital_id>/doctor-requests/<int:request_id>/approve/",
        ApproveHospitalDoctorRequestView.as_view(),
        name="hospital-doctor-request-approve",
    ),
    path(
        "<int:hospital_id>/doctor-requests/<int:request_id>/reject/",
        RejectHospitalDoctorRequestView.as_view(),
        name="hospital-doctor-request-reject",
    ),
    path("<int:hospital_id>/doctors/", HospitalDoctorsView.as_view(), name="hospital-doctors"),
]

