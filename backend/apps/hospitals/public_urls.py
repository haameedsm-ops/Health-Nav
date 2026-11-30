from django.urls import path

from .directory_views import (
    PublicDepartmentDetailView,
    PublicDepartmentListView,
    PublicDiagnosticTestDetailView,
    PublicDiagnosticTestListView,
    PublicFacilityDetailView,
    PublicFacilityListView,
    PublicHospitalServiceDetailView,
    PublicHospitalServiceListView,
)

urlpatterns = [
    path("<int:hospital_id>/departments/", PublicDepartmentListView.as_view(), name="public-departments"),
    path(
        "<int:hospital_id>/departments/<int:department_id>/",
        PublicDepartmentDetailView.as_view(),
        name="public-department-detail",
    ),
    path("<int:hospital_id>/facilities/", PublicFacilityListView.as_view(), name="public-facilities"),
    path(
        "<int:hospital_id>/facilities/<int:facility_id>/",
        PublicFacilityDetailView.as_view(),
        name="public-facility-detail",
    ),
    path("<int:hospital_id>/services/", PublicHospitalServiceListView.as_view(), name="public-services"),
    path(
        "<int:hospital_id>/services/<int:service_id>/",
        PublicHospitalServiceDetailView.as_view(),
        name="public-service-detail",
    ),
    path("<int:hospital_id>/diagnostics/", PublicDiagnosticTestListView.as_view(), name="public-diagnostics"),
    path(
        "<int:hospital_id>/diagnostics/<int:diagnostic_id>/",
        PublicDiagnosticTestDetailView.as_view(),
        name="public-diagnostic-detail",
    ),
]

