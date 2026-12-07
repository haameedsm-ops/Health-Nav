from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.db import models
from django.db.models import Case, IntegerField, Value, When
from django.db.models.functions import Lower
from django.utils import timezone

from common.models import TimestampedModel
from apps.accounts.managers import UserManager


class User(AbstractBaseUser, PermissionsMixin, TimestampedModel):
    full_name = models.CharField(max_length=200)
    email = models.EmailField(max_length=254, unique=True)
    phone = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    activation_required = models.BooleanField(default=False)
    is_staff = models.BooleanField(default=False)
    email_verified_at = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["full_name", "id"]
        constraints = [
            models.UniqueConstraint(
                Lower("email"),
                name="accounts_user_normalized_email_unique",
            )
        ]

    def __str__(self):
        return self.full_name or self.email


class UserRole(TimestampedModel):
    class Role(models.TextChoices):
        PATIENT = "patient", "Patient"
        DOCTOR = "doctor", "Doctor"
        PLATFORM_ADMIN = "platform_admin", "Platform Admin"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="role_grants")
    role = models.CharField(max_length=32, choices=Role.choices)
    granted_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="granted_roles",
    )
    granted_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)
    active_key = models.GeneratedField(
        expression=Case(
            When(revoked_at__isnull=True, then=Value(1)),
            default=Value(None),
            output_field=IntegerField(),
        ),
        output_field=IntegerField(null=True),
        db_persist=True,
    )

    class Meta:
        ordering = ["role", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "role", "active_key"],
                name="accounts_unique_active_role",
            )
        ]

    def __str__(self):
        state = "revoked" if self.revoked_at else "active"
        return f"{self.user.email}:{self.role}:{state}"


class AccountActivationToken(models.Model):
    class Purpose(models.TextChoices):
        DOCTOR = "doctor", "Doctor"
        HOSPITAL = "hospital", "Hospital"

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="account_activation_tokens",
    )
    hospital = models.ForeignKey(
        "hospitals.Hospital",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="account_activation_tokens",
    )
    hospital_membership = models.ForeignKey(
        "hospitals.HospitalAdminMembership",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="account_activation_tokens",
    )
    purpose = models.CharField(max_length=20, choices=Purpose.choices)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]


class PasswordResetToken(models.Model):
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="password_reset_tokens",
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-id"]
