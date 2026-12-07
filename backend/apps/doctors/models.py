from django.conf import settings
from django.db import models
from django.db.models import Case, IntegerField, Q, Value, When
from django.db.models.functions import Lower
from django.utils import timezone
from django.utils.text import get_valid_filename
from pathlib import PurePath
from uuid import uuid4

from apps.hospitals.models import Department, Hospital
from common.models import TimestampedModel
from .storage import PrivateVerificationStorage


def verification_document_upload_to(instance, filename):
    extension = PurePath(get_valid_filename(filename)).suffix.lstrip(".").lower()
    return f"{uuid4().hex}.{extension}"


def normalize_registration_number(value):
    if not value:
        return None
    normalized = "".join(character for character in str(value).upper() if character.isalnum())
    return normalized or None


class DoctorProfile(TimestampedModel):
    class VerificationStatus(models.TextChoices):
        NOT_SUBMITTED = "not_submitted", "Not submitted"
        PENDING = "pending", "Pending"
        NEEDS_INFORMATION = "needs_information", "Additional information required"
        RESUBMITTED = "resubmitted", "Resubmitted"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    class ProfessionalCategory(models.TextChoices):
        MODERN_MEDICINE = "modern_medicine", "Modern medicine"
        DENTISTRY = "dentistry", "Dentistry"
        AYURVEDA = "ayurveda", "Ayurveda"
        YOGA_NATUROPATHY = "yoga_naturopathy", "Yoga and naturopathy"
        UNANI = "unani", "Unani"
        SIDDHA = "siddha", "Siddha"
        HOMEOPATHY = "homeopathy", "Homeopathy"
        NURSING = "nursing", "Nursing"
        PHARMACY = "pharmacy", "Pharmacy"
        PHYSIOTHERAPY = "physiotherapy", "Physiotherapy"
        OTHER_HEALTHCARE = "other_healthcare", "Other healthcare profession"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="doctor_profile",
    )
    display_name = models.CharField(max_length=200)
    qualifications = models.CharField(max_length=500)
    specialization = models.CharField(max_length=150)
    experience_years = models.PositiveSmallIntegerField(default=0)
    registration_number = models.CharField(max_length=100, blank=True, default="")
    normalized_registration_number = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        unique=True,
        editable=False,
    )
    professional_category = models.CharField(
        max_length=32,
        choices=ProfessionalCategory.choices,
        blank=True,
        default="",
    )
    issuing_council = models.CharField(max_length=255, blank=True, default="")
    registration_date = models.DateField(null=True, blank=True)
    biography = models.TextField(blank=True, default="")
    languages = models.JSONField(default=list, blank=True)
    practice_city = models.CharField(max_length=100, blank=True, default="")
    practice_state = models.CharField(max_length=100, blank=True, default="")
    consultation_fee = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="INR")
    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.NOT_SUBMITTED,
    )
    is_active = models.BooleanField(default=True)
    public_profile_visible = models.BooleanField(default=False)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_doctor_profiles",
    )
    rejection_reason = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["display_name", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(consultation_fee__isnull=True) | Q(consultation_fee__gte=0),
                name="doctors_consultation_fee_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(experience_years__lte=100),
                name="doctors_experience_years_max_100",
            ),
        ]

    def save(self, *args, **kwargs):
        self.normalized_registration_number = normalize_registration_number(self.registration_number)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.display_name


class DoctorVerificationEvent(models.Model):
    doctor = models.ForeignKey(
        DoctorProfile,
        on_delete=models.CASCADE,
        related_name="verification_events",
    )
    previous_status = models.CharField(
        max_length=20,
        choices=DoctorProfile.VerificationStatus.choices,
        blank=True,
        default="",
    )
    new_status = models.CharField(
        max_length=20,
        choices=DoctorProfile.VerificationStatus.choices,
    )
    reason = models.TextField(blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="doctor_verification_events",
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]


class DoctorVerificationDocument(models.Model):
    class DocumentType(models.TextChoices):
        QUALIFICATION = "qualification", "Qualification evidence"
        REGISTRATION = "registration", "Professional registration evidence"
        OTHER = "other", "Other requested evidence"

    doctor = models.ForeignKey(
        DoctorProfile,
        on_delete=models.CASCADE,
        related_name="verification_documents",
    )
    document_type = models.CharField(max_length=32, choices=DocumentType.choices)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)
    file = models.FileField(
        storage=PrivateVerificationStorage(),
        upload_to=verification_document_upload_to,
        max_length=255,
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.doctor_id}:{self.document_type}:{self.pk}"


class DoctorVerificationDocumentAccessEvent(models.Model):
    document = models.ForeignKey(
        DoctorVerificationDocument,
        on_delete=models.CASCADE,
        related_name="access_events",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="doctor_verification_document_accesses",
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]


class DoctorHospitalAffiliation(TimestampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        REVOKED = "revoked", "Revoked"
        ENDING_REQUESTED = "ending_requested", "Ending requested"
        ENDING_DISPUTED = "ending_disputed", "Ending disputed"

    doctor = models.ForeignKey(
        DoctorProfile,
        on_delete=models.CASCADE,
        related_name="affiliations",
    )
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name="doctor_affiliations",
    )
    invitation = models.OneToOneField(
        "DoctorHospitalInvitation",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="affiliation",
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="doctor_affiliations",
    )
    designation = models.CharField(max_length=150, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    active_key = models.GeneratedField(
        expression=Case(
            When(
                status__in=("pending", "approved", "ending_requested", "ending_disputed"),
                then=Value(1),
            ),
            default=Value(None),
            output_field=IntegerField(),
        ),
        output_field=IntegerField(null=True),
        db_persist=True,
    )
    is_active = models.BooleanField(default=True)
    requested_at = models.DateTimeField(default=timezone.now, editable=False)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_doctor_affiliations",
    )
    rejection_reason = models.TextField(blank=True, default="")
    ending_requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="requested_affiliation_endings",
    )
    ending_requested_at = models.DateTimeField(null=True, blank=True)
    ending_reason = models.TextField(blank=True, default="")
    ending_resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_affiliation_endings",
    )
    ending_resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-requested_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["doctor", "hospital", "active_key"],
                name="doctors_unique_pending_active_affiliation",
            )
        ]

    def __str__(self):
        return f"{self.doctor.display_name} at {self.hospital.name} ({self.status})"


class DoctorHospitalInvitation(TimestampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"
        EXPIRED = "expired", "Expired"
        CANCELLED = "cancelled", "Cancelled"

    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name="doctor_invitations",
    )
    doctor = models.ForeignKey(
        DoctorProfile,
        on_delete=models.CASCADE,
        related_name="hospital_invitations",
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="doctor_invitations",
    )
    designation = models.CharField(max_length=150, blank=True, default="")
    message = models.TextField(max_length=2000, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    active_key = models.GeneratedField(
        expression=Case(
            When(status="pending", then=Value(1)),
            default=Value(None),
            output_field=IntegerField(),
        ),
        output_field=IntegerField(null=True),
        db_persist=True,
    )
    token_hash = models.CharField(max_length=64, unique=True, editable=False)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="sent_doctor_invitations",
    )
    expires_at = models.DateTimeField()
    responded_at = models.DateTimeField(null=True, blank=True)
    responded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="responded_doctor_invitations",
    )
    response_reason = models.TextField(max_length=2000, blank=True, default="")
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="cancelled_doctor_invitations",
    )

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["hospital", "doctor", "active_key"],
                name="doctors_unique_pending_hospital_invitation",
            )
        ]

    def __str__(self):
        return f"{self.hospital.name} invites {self.doctor.display_name}"


class DoctorAffiliationEvent(models.Model):
    affiliation = models.ForeignKey(
        DoctorHospitalAffiliation,
        on_delete=models.CASCADE,
        related_name="status_events",
    )
    previous_status = models.CharField(
        max_length=20,
        choices=DoctorHospitalAffiliation.Status.choices,
        blank=True,
        default="",
    )
    new_status = models.CharField(
        max_length=20,
        choices=DoctorHospitalAffiliation.Status.choices,
    )
    reason = models.TextField(blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="doctor_affiliation_events",
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]


class HospitalDoctorListing(TimestampedModel):
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name="doctor_listings",
    )
    display_name = models.CharField(max_length=200)
    normalized_name = models.GeneratedField(
        expression=Lower("display_name"),
        output_field=models.CharField(max_length=200),
        db_persist=True,
    )
    qualifications = models.CharField(max_length=500, blank=True, default="")
    specialization = models.CharField(max_length=150, blank=True, default="")
    experience_years = models.PositiveSmallIntegerField(default=0)
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="doctor_listings",
    )
    designation = models.CharField(max_length=150, blank=True, default="")
    consultation_fee = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="INR")
    languages = models.JSONField(default=list, blank=True)
    schedule = models.JSONField(default=list, blank=True)
    linked_doctor = models.ForeignKey(
        DoctorProfile,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="hospital_listings",
    )
    is_active = models.BooleanField(default=True)
    active_key = models.GeneratedField(
        expression=Case(
            When(is_active=True, then=Value(1)),
            default=Value(None),
            output_field=IntegerField(),
        ),
        output_field=IntegerField(null=True),
        db_persist=True,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_hospital_doctor_listings",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_hospital_doctor_listings",
    )

    class Meta:
        ordering = ["display_name", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(consultation_fee__isnull=True) | Q(consultation_fee__gte=0),
                name="doctors_listing_fee_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(experience_years__lte=100),
                name="doctors_listing_experience_max_100",
            ),
            models.UniqueConstraint(
                fields=["hospital", "normalized_name", "active_key"],
                name="doctors_unique_active_listing_name",
            ),
            models.UniqueConstraint(
                fields=["hospital", "linked_doctor", "active_key"],
                name="doctors_unique_active_linked_listing",
            ),
        ]

    def __str__(self):
        return f"{self.display_name} at {self.hospital.name}"


class HospitalDoctorListingAudit(models.Model):
    class Action(models.TextChoices):
        CREATE = "create", "Create"
        EDIT = "edit", "Edit"
        DEACTIVATE = "deactivate", "Deactivate"
        RESTORE = "restore", "Restore"
        CLAIM_LINK = "claim_link", "Claim link"

    listing = models.ForeignKey(
        HospitalDoctorListing,
        on_delete=models.PROTECT,
        related_name="audit_events",
    )
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.PROTECT,
        related_name="doctor_listing_audit_events",
    )
    action = models.CharField(max_length=20, choices=Action.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="hospital_doctor_listing_audit_events",
    )
    reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]


class DoctorListingClaim(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        DISPUTED = "disputed", "Disputed"
        CANCELLED = "cancelled", "Cancelled"

    class HospitalDecision(models.TextChoices):
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    doctor = models.ForeignKey(
        DoctorProfile,
        on_delete=models.CASCADE,
        related_name="listing_claims",
    )
    listing = models.ForeignKey(
        HospitalDoctorListing,
        on_delete=models.PROTECT,
        related_name="claims",
    )
    previous_claim = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resubmissions",
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    active_key = models.GeneratedField(
        expression=Case(
            When(status__in=("pending", "disputed"), then=Value(1)),
            default=Value(None),
            output_field=IntegerField(),
        ),
        output_field=IntegerField(null=True),
        db_persist=True,
    )
    hospital_decision = models.CharField(
        max_length=20,
        choices=HospitalDecision.choices,
        blank=True,
        default="",
    )
    claim_reason = models.TextField(blank=True, default="")
    hospital_decision_reason = models.TextField(blank=True, default="")
    hospital_decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="decided_doctor_listing_claims",
    )
    hospital_decided_at = models.DateTimeField(null=True, blank=True)
    dispute_reason = models.TextField(blank=True, default="")
    disputed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="disputed_doctor_listing_claims",
    )
    disputed_at = models.DateTimeField(null=True, blank=True)
    resolution_reason = models.TextField(blank=True, default="")
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_doctor_listing_claims",
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["doctor", "listing", "active_key"],
                name="doctors_unique_active_doctor_claim",
            ),
            models.UniqueConstraint(
                fields=["listing", "active_key"],
                name="doctors_unique_active_listing_claim",
            ),
        ]

    def __str__(self):
        return f"{self.doctor.display_name} claims {self.listing.display_name} ({self.status})"


class DoctorListingClaimEvent(models.Model):
    claim = models.ForeignKey(
        DoctorListingClaim,
        on_delete=models.CASCADE,
        related_name="events",
    )
    previous_status = models.CharField(
        max_length=20,
        choices=DoctorListingClaim.Status.choices,
        blank=True,
        default="",
    )
    new_status = models.CharField(max_length=20, choices=DoctorListingClaim.Status.choices)
    hospital_decision = models.CharField(
        max_length=20,
        choices=DoctorListingClaim.HospitalDecision.choices,
        blank=True,
        default="",
    )
    reason = models.TextField(blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="doctor_listing_claim_events",
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]
