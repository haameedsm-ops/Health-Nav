from django.urls import path

from .views import (
    ApproveHospitalView,
    BeginHospitalReviewView,
    PlatformApplicationsView,
    PlatformHospitalDetailView,
    PlatformHospitalDocumentView,
    RequestHospitalInformationView,
    RejectHospitalView,
    ReinstateHospitalView,
    SuspendHospitalView,
)

urlpatterns = [
    path("applications/", PlatformApplicationsView.as_view(), name="platform-hospital-applications"),
    path("applications/<int:hospital_id>/", PlatformHospitalDetailView.as_view(), name="platform-hospital-application-detail"),
    path("applications/<int:hospital_id>/documents/<int:document_id>/", PlatformHospitalDocumentView.as_view(), name="platform-hospital-document"),
    path("applications/<int:hospital_id>/begin-review/", BeginHospitalReviewView.as_view(), name="platform-hospital-begin-review"),
    path("applications/<int:hospital_id>/request-information/", RequestHospitalInformationView.as_view(), name="platform-hospital-request-information"),
    path("applications/<int:hospital_id>/approve/", ApproveHospitalView.as_view(), name="platform-hospital-approve"),
    path("applications/<int:hospital_id>/reject/", RejectHospitalView.as_view(), name="platform-hospital-reject"),
    path("<int:hospital_id>/suspend/", SuspendHospitalView.as_view(), name="platform-hospital-suspend"),
    path("<int:hospital_id>/reinstate/", ReinstateHospitalView.as_view(), name="platform-hospital-reinstate"),
]
