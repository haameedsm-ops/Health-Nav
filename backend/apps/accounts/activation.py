import hashlib
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from .models import AccountActivationToken


logger = logging.getLogger(__name__)


class ActivationNotEligible(Exception):
    pass


def activation_is_eligible(user, purpose, hospital=None, hospital_membership_id=None):
    if user.is_active or not user.activation_required:
        return False

    from apps.accounts.roles import active_roles

    if purpose == AccountActivationToken.Purpose.DOCTOR:
        from apps.doctors.models import DoctorProfile
        from apps.hospitals.models import HospitalAdminMembership

        return (
            hospital is None
            and hospital_membership_id is None
            and active_roles(user) == ["doctor"]
            and DoctorProfile.objects.filter(
                user=user,
                is_active=True,
                verification_status=DoctorProfile.VerificationStatus.APPROVED,
            ).exists()
            and not HospitalAdminMembership.objects.filter(
                user=user,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).exists()
        )

    if purpose == AccountActivationToken.Purpose.HOSPITAL:
        from apps.doctors.models import DoctorProfile
        from apps.hospitals.models import Hospital, HospitalAdminMembership

        hospital_id = getattr(hospital, "pk", hospital)
        if not hospital_id or hospital_membership_id is None or active_roles(user):
            return False
        memberships = HospitalAdminMembership.objects.filter(
            user=user,
            hospital_id=hospital_id,
            status=HospitalAdminMembership.Status.ACTIVE,
        )
        membership_matches = memberships.filter(pk=hospital_membership_id).exists()
        return (
            Hospital.objects.filter(pk=hospital_id, status=Hospital.Status.APPROVED).exists()
            and membership_matches
            and HospitalAdminMembership.objects.filter(
                user=user,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).count() == 1
            and not DoctorProfile.objects.filter(user=user).exists()
        )

    return False


def activation_resend_wait_seconds(user, purpose):
    cooldown = int(getattr(settings, "ACCOUNT_ACTIVATION_RESEND_COOLDOWN_SECONDS", 300))
    if cooldown <= 0:
        return 0
    latest = AccountActivationToken.objects.filter(
        user=user,
        purpose=purpose,
    ).order_by("-created_at", "-id").first()
    if latest is None:
        return 0
    remaining = (latest.created_at + timedelta(seconds=cooldown) - timezone.now()).total_seconds()
    return max(0, int(remaining) + 1)


def issue_account_activation(user, purpose, hospital=None):
    membership = None
    hospital_id = getattr(hospital, "pk", hospital)
    if purpose == AccountActivationToken.Purpose.HOSPITAL:
        from apps.hospitals.models import HospitalAdminMembership

        memberships = HospitalAdminMembership.objects.filter(
            user=user,
            hospital_id=hospital_id,
            status=HospitalAdminMembership.Status.ACTIVE,
        )
        if memberships.count() == 1:
            membership = memberships.get()
    if not activation_is_eligible(
        user,
        purpose,
        hospital,
        membership.pk if membership is not None else None,
    ):
        raise ActivationNotEligible("The account is not eligible for this activation purpose.")

    AccountActivationToken.objects.filter(
        user=user,
        purpose=purpose,
        used_at__isnull=True,
        revoked_at__isnull=True,
    ).update(revoked_at=timezone.now())

    raw_token = secrets.token_urlsafe(48)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    lifetime = getattr(settings, "ACCOUNT_ACTIVATION_TOKEN_LIFETIME_MINUTES", 1440)
    AccountActivationToken.objects.create(
        user=user,
        hospital_id=hospital_id,
        hospital_membership=membership,
        purpose=purpose,
        token_hash=token_hash,
        expires_at=timezone.now() + timedelta(minutes=lifetime),
    )
    return raw_token


def send_account_activation_email(user, purpose, raw_token):
    account_name = "doctor" if purpose == AccountActivationToken.Purpose.DOCTOR else "hospital administrator"
    subject = f"HealthNav {account_name.title()} Account Activation"
    lifetime = getattr(settings, "ACCOUNT_ACTIVATION_TOKEN_LIFETIME_MINUTES", 1440)
    activation_url = (
        f"{settings.PASSWORD_RESET_FRONTEND_URL}/activate-account/{raw_token}"
    )
    message = (
        f"Your HealthNav {account_name} account has been approved.\n\n"
        "Create your password using this secure one-time activation link:\n"
        f"{activation_url}\n\n"
        f"This link expires in {lifetime // 60} hours and can be used once.\n\n"
        "If you did not expect this account, ignore this email."
    )
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except Exception as exc:
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        AccountActivationToken.objects.filter(
            token_hash=token_hash,
            used_at__isnull=True,
            revoked_at__isnull=True,
        ).update(revoked_at=timezone.now())
        logger.error(
            "HealthNav account activation email delivery failed (%s); activation token revoked.",
            type(exc).__name__,
        )
        return False
    return True
