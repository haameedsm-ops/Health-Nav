from django.conf import settings
from django.db import models
from django.db.models import Case, IntegerField, Q, Value, When
from django.db.models.functions import Lower
from django.utils import timezone
from django.utils.text import get_valid_filename
from pathlib import PurePath
from uuid import uuid4

from common.models import TimestampedModel
from apps.doctors.storage import PrivateVerificationStorage


def hospital_document_upload_to(instance, filename):
    extension = PurePath(get_valid_filename(filename)).suffix.lstrip(".").lower()
    return f"{uuid4().hex}.{extension}"


class Hospital(TimestampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        UNDER_REVIEW = "under_review", "Under review"
        NEEDS_INFORMATION = "needs_information", "Additional information required"
        RESUBMITTED = "resubmitted", "Resubmitted"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        SUSPENDED = "suspended", "Suspended"

    name = models.CharField(max_length=255)
    hospital_type = models.CharField(max_length=50, blank=True, default="")
    registration_number = models.CharField(max_length=100, blank=True, unique=True, null=True)
    registration_type = models.CharField(max_length=100, blank=True, default="")
    established_year = models.PositiveSmallIntegerField(null=True, blank=True)
    description = models.TextField(blank=True, default="")
    website = models.URLField(max_length=255, blank=True, default="")
    address = models.CharField(max_length=500, blank=True, default="")
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    postal_code = models.CharField(max_length=20, blank=True, default="")
    contact_email = models.EmailField(max_length=254)
    contact_phone = models.CharField(max_length=30)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    total_beds = models.PositiveIntegerField(null=True, blank=True)
    emergency_available = models.BooleanField(default=False)
    available_24_hours = models.BooleanField(default=False)
    opening_time = models.TimeField(null=True, blank=True)
    closing_time = models.TimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_hospitals",
    )
    rejection_reason = models.TextField(blank=True, default="")
    suspension_reason = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["name", "id"]

    def __str__(self):
        return f"{self.name} ({self.status})"


class HospitalAdminMembership(TimestampedModel):
    class Status(models.TextChoices):
        INVITED = "invited", "Invited"
        ACTIVE = "active", "Active"
        REVOKED = "revoked", "Revoked"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="hospital_memberships")
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="admin_memberships")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="granted_hospital_memberships",
    )
    active_key = models.GeneratedField(
        expression=Case(
            When(status="active", then=Value(1)),
            default=Value(None),
            output_field=IntegerField(),
        ),
        output_field=IntegerField(null=True),
        db_persist=True,
    )

    class Meta:
        ordering = ["hospital__name", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "hospital", "active_key"],
                name="hospitals_unique_active_membership",
            )
        ]

    def __str__(self):
        return f"{self.user.email}:{self.hospital.name}:{self.status}"


class HospitalStatusEvent(models.Model):
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name="status_events",
    )
    previous_status = models.CharField(
        max_length=20,
        choices=Hospital.Status.choices,
        blank=True,
        default="",
    )
    new_status = models.CharField(max_length=20, choices=Hospital.Status.choices)
    reason = models.TextField(blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="hospital_status_events",
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.hospital.name}: {self.previous_status or 'new'} -> {self.new_status}"


class HospitalApplicationDocument(models.Model):
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name="application_documents",
    )
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)
    file = models.FileField(
        storage=PrivateVerificationStorage(),
        upload_to=hospital_document_upload_to,
        max_length=255,
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.hospital_id}:{self.pk}"


class HospitalApplicationDocumentAccessEvent(models.Model):
    document = models.ForeignKey(
        HospitalApplicationDocument,
        on_delete=models.CASCADE,
        related_name="access_events",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="hospital_document_accesses",
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]


class Department(TimestampedModel):
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="departments")
    name = models.CharField(max_length=150)
    normalized_name = models.GeneratedField(
        expression=Lower("name"),
        output_field=models.CharField(max_length=150),
        db_persist=True,
    )
    description = models.TextField(blank=True, default="")
    head_of_department = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="headed_departments",
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["hospital", "normalized_name"],
                name="hospitals_unique_department_name",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.hospital.name})"


class Facility(TimestampedModel):
    class Category(models.TextChoices):
        EMERGENCY = "emergency", "Emergency"
        CRITICAL_CARE = "critical_care", "Critical care"
        TRANSPORT = "transport", "Transport"
        PHARMACY = "pharmacy", "Pharmacy"
        SUPPORT = "support", "Support"
        IMAGING = "imaging", "Imaging"
        ACCOMMODATION = "accommodation", "Accommodation"
        ACCESSIBILITY = "accessibility", "Accessibility"
        OTHER = "other", "Other"

    class Availability(models.TextChoices):
        AVAILABLE = "available", "Available"
        UNAVAILABLE = "unavailable", "Unavailable"
        MAINTENANCE = "maintenance", "Maintenance"

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="facilities")
    name = models.CharField(max_length=150)
    normalized_name = models.GeneratedField(
        expression=Lower("name"),
        output_field=models.CharField(max_length=150),
        db_persist=True,
    )
    category = models.CharField(max_length=32, choices=Category.choices, default=Category.OTHER)
    description = models.TextField(blank=True, default="")
    availability = models.CharField(
        max_length=20,
        choices=Availability.choices,
        default=Availability.AVAILABLE,
    )
    opening_time = models.TimeField(null=True, blank=True)
    closing_time = models.TimeField(null=True, blank=True)
    charges = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["hospital", "normalized_name"],
                name="hospitals_unique_facility_name",
            ),
            models.CheckConstraint(
                condition=Q(charges__isnull=True) | Q(charges__gte=0),
                name="hospitals_facility_charges_nonnegative",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.hospital.name})"


class HospitalService(TimestampedModel):
    class Category(models.TextChoices):
        CONSULTATION = "consultation", "Consultation"
        EMERGENCY = "emergency", "Emergency"
        SURGERY = "surgery", "Surgery"
        THERAPY = "therapy", "Therapy"
        OTHER = "other", "Other"

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="services")
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="services",
    )
    name = models.CharField(max_length=200)
    normalized_name = models.GeneratedField(
        expression=Lower("name"),
        output_field=models.CharField(max_length=200),
        db_persist=True,
    )
    description = models.TextField(blank=True, default="")
    category = models.CharField(max_length=32, choices=Category.choices, default=Category.OTHER)
    price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="INR")
    is_available = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["hospital", "normalized_name"],
                name="hospitals_unique_service_name",
            ),
            models.CheckConstraint(
                condition=Q(price__isnull=True) | Q(price__gte=0),
                name="hospitals_service_price_nonnegative",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.hospital.name})"


class DiagnosticTest(TimestampedModel):
    class Category(models.TextChoices):
        BLOOD = "blood", "Blood tests"
        URINE = "urine", "Urine tests"
        IMAGING = "imaging", "Imaging"
        CARDIOLOGY = "cardiology", "Cardiology"
        PATHOLOGY = "pathology", "Pathology"
        MICROBIOLOGY = "microbiology", "Microbiology"
        OTHER = "other", "Other"

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="diagnostic_tests")
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="diagnostic_tests",
    )
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=80, null=True, blank=True)
    category = models.CharField(max_length=24, choices=Category.choices)
    description = models.TextField(blank=True, default="")
    price = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, default="INR")
    turnaround_time_minutes = models.PositiveIntegerField(null=True, blank=True)
    is_available = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["hospital", "code"],
                name="hospitals_unique_diagnostic_code",
            ),
            models.CheckConstraint(
                condition=Q(price__gte=0),
                name="hospitals_diagnostic_price_nonnegative",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.hospital.name})"
