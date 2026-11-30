from django.urls import path

from .views import PublicDoctorDetailView, PublicDoctorListView

urlpatterns = [
    path("", PublicDoctorListView.as_view(), name="public-doctors"),
    path("<int:doctor_id>/", PublicDoctorDetailView.as_view(), name="public-doctor-detail"),
]

