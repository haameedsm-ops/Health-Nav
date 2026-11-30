from django.db import transaction
from django.utils import timezone

from .models import UserRole


def active_roles(user):
    if not user or not user.is_authenticated:
        return []
    return list(
        UserRole.objects.filter(user=user, revoked_at__isnull=True).values_list("role", flat=True)
    )


def has_active_role(user, role):
    return bool(user and user.is_authenticated and role in active_roles(user))


@transaction.atomic
def grant_role(user, role, granted_by=None, self_registration=False):
    if role not in UserRole.Role.values:
        raise ValueError("Unsupported role")
    if role == UserRole.Role.PATIENT:
        pass
    elif role == UserRole.Role.DOCTOR:
        authorized = bool(
            granted_by
            and (
                granted_by.is_superuser
                or has_active_role(granted_by, UserRole.Role.PLATFORM_ADMIN)
            )
        )
        new_account_registration = bool(self_registration and not user.role_grants.exists())
        if not authorized and not new_account_registration:
            raise ValueError("Doctor roles require authorized onboarding or registration of a new account")
    elif role == UserRole.Role.PLATFORM_ADMIN:
        authorized = bool(
            granted_by
            and (
                granted_by.is_superuser
                or has_active_role(granted_by, UserRole.Role.PLATFORM_ADMIN)
            )
        )
        if not authorized:
            raise ValueError("Doctor and Platform Admin roles require authorized onboarding")
    grant = UserRole.objects.filter(user=user, role=role, revoked_at__isnull=True).first()
    if grant:
        return grant
    return UserRole.objects.create(user=user, role=role, granted_by=granted_by)


@transaction.atomic
def bootstrap_platform_admin(user):
    """Grant the first Platform Admin role during trusted CLI provisioning."""
    if not user.pk or not user.is_active:
        raise ValueError("An active, saved user is required for Platform Admin bootstrap.")
    if UserRole.objects.filter(role=UserRole.Role.PLATFORM_ADMIN).exists():
        raise ValueError("A Platform Admin role has already been configured.")
    return UserRole.objects.create(
        user=user,
        role=UserRole.Role.PLATFORM_ADMIN,
    )


@transaction.atomic
def revoke_role(user, role):
    return UserRole.objects.filter(user=user, role=role, revoked_at__isnull=True).update(
        revoked_at=timezone.now()
    )
