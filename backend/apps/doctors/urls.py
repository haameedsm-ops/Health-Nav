from django.urls import path

from .views import (
    CancelDoctorAffiliationView,
    DoctorInvitationListView,
    DoctorRespondInvitationView,
    CancelDoctorListingClaimView,
    DisputeDoctorListingClaimView,
    DoctorListingClaimsView,
    DoctorRespondAffiliationEndView,
    DoctorAffiliationDetailView,
    DoctorAffiliationListCreateView,
    DoctorMeStatusView,
    DoctorMeView,
    DoctorRequestAffiliationEndView,
    ResubmitDoctorListingClaimView,
    DoctorVerificationDocumentListCreateView,
    DoctorVerificationSubmissionView,
)

urlpatterns = [
    path("me/", DoctorMeView.as_view(), name="doctor-me"),
    path("me/status/", DoctorMeStatusView.as_view(), name="doctor-me-status"),
    path("invitations/", DoctorInvitationListView.as_view(), name="doctor-invitations"),
    path(
        "invitations/<int:invitation_id>/respond/",
        DoctorRespondInvitationView.as_view(),
        name="doctor-invitation-respond",
    ),
    path("me/verification/", DoctorVerificationSubmissionView.as_view(), name="doctor-verification-submit"),
    path(
        "me/verification/documents/",
        DoctorVerificationDocumentListCreateView.as_view(),
        name="doctor-verification-documents",
    ),
    path("affiliations/", DoctorAffiliationListCreateView.as_view(), name="doctor-affiliations"),
    path("listing-claims/", DoctorListingClaimsView.as_view(), name="doctor-listing-claims"),
    path(
        "listing-claims/<int:claim_id>/cancel/",
        CancelDoctorListingClaimView.as_view(),
        name="doctor-listing-claim-cancel",
    ),
    path(
        "listing-claims/<int:claim_id>/resubmit/",
        ResubmitDoctorListingClaimView.as_view(),
        name="doctor-listing-claim-resubmit",
    ),
    path(
        "listing-claims/<int:claim_id>/dispute/",
        DisputeDoctorListingClaimView.as_view(),
        name="doctor-listing-claim-dispute",
    ),
    path(
        "affiliations/<int:affiliation_id>/cancel/",
        CancelDoctorAffiliationView.as_view(),
        name="doctor-affiliation-cancel",
    ),
    path(
        "affiliations/<int:affiliation_id>/end/",
        DoctorRequestAffiliationEndView.as_view(),
        name="doctor-affiliation-end",
    ),
    path(
        "affiliations/<int:affiliation_id>/respond-ending/",
        DoctorRespondAffiliationEndView.as_view(),
        name="doctor-affiliation-respond-ending",
    ),
    path(
        "affiliations/<int:affiliation_id>/",
        DoctorAffiliationDetailView.as_view(),
        name="doctor-affiliation-detail",
    ),
]
