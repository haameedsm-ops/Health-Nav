from django.urls import path

from .views import (
    HospitalCancelDoctorInvitationView,
    HospitalDoctorDirectorySearchView,
    HospitalDoctorInvitationDetailView,
    HospitalDoctorInvitationListCreateView,
    ApproveHospitalDoctorRequestView,
    ApproveHospitalDoctorListingClaimView,
    HospitalDoctorRequestDetailView,
    HospitalDoctorRequestsView,
    HospitalDoctorListingClaimsView,
    HospitalDoctorListingDetailView,
    HospitalDoctorListingsView,
    HospitalRequestAffiliationEndView,
    HospitalRespondAffiliationEndView,
    HospitalDoctorsView,
    RejectHospitalDoctorListingClaimView,
    RejectHospitalDoctorRequestView,
)

urlpatterns = [
    path("<int:hospital_id>/doctor-directory/", HospitalDoctorDirectorySearchView.as_view(), name="hospital-doctor-directory"),
    path("<int:hospital_id>/doctor-invitations/", HospitalDoctorInvitationListCreateView.as_view(), name="hospital-doctor-invitations"),
    path(
        "<int:hospital_id>/doctor-invitations/<int:invitation_id>/",
        HospitalDoctorInvitationDetailView.as_view(),
        name="hospital-doctor-invitation-detail",
    ),
    path(
        "<int:hospital_id>/doctor-invitations/<int:invitation_id>/cancel/",
        HospitalCancelDoctorInvitationView.as_view(),
        name="hospital-doctor-invitation-cancel",
    ),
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
    path(
        "<int:hospital_id>/doctor-requests/<int:request_id>/end/",
        HospitalRequestAffiliationEndView.as_view(),
        name="hospital-doctor-request-end",
    ),
    path(
        "<int:hospital_id>/doctor-requests/<int:request_id>/respond-ending/",
        HospitalRespondAffiliationEndView.as_view(),
        name="hospital-doctor-request-respond-ending",
    ),
    path("<int:hospital_id>/doctors/", HospitalDoctorsView.as_view(), name="hospital-doctors"),
    path(
        "<int:hospital_id>/doctor-listings/",
        HospitalDoctorListingsView.as_view(),
        name="hospital-doctor-listings",
    ),
    path(
        "<int:hospital_id>/doctor-listings/<int:listing_id>/",
        HospitalDoctorListingDetailView.as_view(),
        name="hospital-doctor-listing-detail",
    ),
    path(
        "<int:hospital_id>/doctor-listing-claims/",
        HospitalDoctorListingClaimsView.as_view(),
        name="hospital-doctor-listing-claims",
    ),
    path(
        "<int:hospital_id>/doctor-listing-claims/<int:claim_id>/approve/",
        ApproveHospitalDoctorListingClaimView.as_view(),
        name="hospital-doctor-listing-claim-approve",
    ),
    path(
        "<int:hospital_id>/doctor-listing-claims/<int:claim_id>/reject/",
        RejectHospitalDoctorListingClaimView.as_view(),
        name="hospital-doctor-listing-claim-reject",
    ),
]
