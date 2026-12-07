from django.urls import path

from .views import (
    HospitalProfileView,
    HospitalActivityView,
    HospitalApplicationResponseView,
    HospitalRegistrationView,
    MyHospitalApplicationsView,
    PublicHospitalDetailView,
    PublicHospitalListView,
)
from .directory_views import (
    DepartmentDetailView,
    DepartmentListCreateView,
    DiagnosticTestDetailView,
    DiagnosticTestListCreateView,
    FacilityDetailView,
    FacilityListCreateView,
    HospitalServiceDetailView,
    HospitalServiceListCreateView,
    PublicDepartmentDiscoveryView,
    PublicHospitalFilterOptionsView,
)

urlpatterns = [
    path("public/departments/", PublicDepartmentDiscoveryView.as_view(), name="public-department-discovery"),
    path("public/filter-options/", PublicHospitalFilterOptionsView.as_view(), name="public-hospital-filter-options"),
    path("", PublicHospitalListView.as_view(), name="public-hospital-list"),
    path("registration/", HospitalRegistrationView.as_view(), name="hospital-registration"),
    path("my-application/", MyHospitalApplicationsView.as_view(), name="my-hospital-applications"),
    path(
        "<int:hospital_id>/application-response/",
        HospitalApplicationResponseView.as_view(),
        name="hospital-application-response",
    ),
    path("<int:hospital_id>/departments/", DepartmentListCreateView.as_view(), name="hospital-departments"),
    path(
        "<int:hospital_id>/departments/<int:department_id>/",
        DepartmentDetailView.as_view(),
        name="hospital-department-detail",
    ),
    path("<int:hospital_id>/facilities/", FacilityListCreateView.as_view(), name="hospital-facilities"),
    path(
        "<int:hospital_id>/facilities/<int:facility_id>/",
        FacilityDetailView.as_view(),
        name="hospital-facility-detail",
    ),
    path("<int:hospital_id>/services/", HospitalServiceListCreateView.as_view(), name="hospital-services"),
    path(
        "<int:hospital_id>/services/<int:service_id>/",
        HospitalServiceDetailView.as_view(),
        name="hospital-service-detail",
    ),
    path(
        "<int:hospital_id>/diagnostics/",
        DiagnosticTestListCreateView.as_view(),
        name="hospital-diagnostics",
    ),
    path(
        "<int:hospital_id>/diagnostics/<int:diagnostic_id>/",
        DiagnosticTestDetailView.as_view(),
        name="hospital-diagnostic-detail",
    ),
    path("<int:hospital_id>/profile/", HospitalProfileView.as_view(), name="hospital-profile"),
    path("<int:hospital_id>/activity/", HospitalActivityView.as_view(), name="hospital-activity"),
    path("<int:hospital_id>/", PublicHospitalDetailView.as_view(), name="public-hospital-detail"),
]
