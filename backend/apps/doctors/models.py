from django.conf import settings
from django.db import models
from django.db.models import Case, IntegerField, Q, Value, When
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
    consultation_fee = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="INR")
    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.NOT_SUBMITTED,
    )
    is_active = models.BooleanField(default=True)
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
            When(status__in=("pending", "approved"), then=Value(1)),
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
