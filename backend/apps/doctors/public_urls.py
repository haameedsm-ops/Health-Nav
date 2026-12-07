from django.urls import path

from .views import (
    PublicDoctorDetailView,
    PublicDoctorListView,
    PublicHospitalDoctorListingsView,
)

urlpatterns = [
    path("hospital-listings/", PublicHospitalDoctorListingsView.as_view(), name="public-hospital-doctor-listings"),
    path("", PublicDoctorListView.as_view(), name="public-doctors"),
    path("<int:doctor_id>/", PublicDoctorDetailView.as_view(), name="public-doctor-detail"),
]
