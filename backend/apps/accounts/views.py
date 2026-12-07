from django.conf import settings
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.middleware.csrf import get_token
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
import hashlib
import secrets
from datetime import timedelta

from .activation import activation_is_eligible
from .models import AccountActivationToken, PasswordResetToken, User
from .roles import grant_role
from .serializers import (
    AccountActivationConfirmSerializer,
    LoginSerializer,
    PatientRegistrationSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    UserSummarySerializer,
)


def set_refresh_cookie(response, refresh_token):
    response.set_cookie(
        settings.REFRESH_COOKIE_NAME,
        str(refresh_token),
        httponly=True,
        secure=settings.REFRESH_COOKIE_SECURE,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        path="/api/v1/auth/",
    )


def csrf_valid(request):
    cookie = request.COOKIES.get(settings.CSRF_COOKIE_NAME)
    header = request.headers.get("X-CSRFToken")
    return bool(cookie and header and cookie == header)


class PatientRegistrationView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = PatientRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    email=serializer.validated_data["email"],
                    password=serializer.validated_data["password"],
                    full_name=serializer.validated_data["full_name"],
                    phone=serializer.validated_data.get("phone", ""),
                )
                grant_role(user, "patient")
        except IntegrityError as exc:
            raise serializers.ValidationError(
                {"email": "An account with this email already exists."}
            ) from exc
        refresh = RefreshToken.for_user(user)
        response = Response(
            {
                "success": True,
                "user": UserSummarySerializer(user).data,
                "access": str(refresh.access_token),
            },
            status=status.HTTP_201_CREATED,
        )
        set_refresh_cookie(response, refresh)
        response.set_cookie(
            settings.CSRF_COOKIE_NAME,
            get_token(request),
            secure=settings.REFRESH_COOKIE_SECURE,
            samesite=settings.REFRESH_COOKIE_SAMESITE,
        )
        return response


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        refresh = RefreshToken.for_user(user)
        response = Response(
            {
                "success": True,
                "access": str(refresh.access_token),
                "user": UserSummarySerializer(user).data,
            }
        )
        set_refresh_cookie(response, refresh)
        response.set_cookie(
            settings.CSRF_COOKIE_NAME,
            get_token(request),
            secure=settings.REFRESH_COOKIE_SECURE,
            samesite=settings.REFRESH_COOKIE_SAMESITE,
        )
        return response


class RefreshView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        body_refresh = request.data.get("refresh")
        refresh_value = body_refresh or request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not body_refresh and refresh_value and not csrf_valid(request):
            return Response(
                {"success": False, "error": {"code": "csrf_failed", "message": "A valid CSRF token is required.", "details": None}},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not refresh_value:
            return Response(
                {"success": False, "error": {"code": "invalid_token", "message": "Refresh token is required.", "details": None}},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            refresh = RefreshToken(refresh_value)
            user = User.objects.get(
                id=refresh["user_id"],
                is_active=True,
                activation_required=False,
            )
            refresh.blacklist()
            new_refresh = RefreshToken.for_user(user)
        except (TokenError, User.DoesNotExist, KeyError, TypeError):
            return Response(
                {"success": False, "error": {"code": "invalid_token", "message": "Refresh token is invalid or expired.", "details": None}},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        response = Response({"success": True, "access": str(new_refresh.access_token)})
        set_refresh_cookie(response, new_refresh)
        return response


class AccountActivationConfirmView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = AccountActivationConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token_hash = hashlib.sha256(serializer.validated_data["token"].encode("utf-8")).hexdigest()
        now = timezone.now()
        from apps.doctors.models import DoctorProfile
        from apps.hospitals.models import Hospital, HospitalAdminMembership

        try:
            with transaction.atomic():
                candidate = AccountActivationToken.objects.only(
                    "id",
                    "user_id",
                    "purpose",
                    "hospital_id",
                    "hospital_membership_id",
                ).get(token_hash=token_hash)
                if candidate.purpose == AccountActivationToken.Purpose.HOSPITAL:
                    if candidate.hospital_id is None or candidate.hospital_membership_id is None:
                        raise serializers.ValidationError({
                            "token": "This activation link is invalid for this account."
                        })
                    Hospital.objects.select_for_update().get(pk=candidate.hospital_id)
                    HospitalAdminMembership.objects.select_for_update().get(
                        pk=candidate.hospital_membership_id,
                        user_id=candidate.user_id,
                        hospital_id=candidate.hospital_id,
                    )
                elif candidate.purpose == AccountActivationToken.Purpose.DOCTOR:
                    DoctorProfile.objects.select_for_update().get(user_id=candidate.user_id)
                user = User.objects.select_for_update().get(pk=candidate.user_id)
                activation = (
                    AccountActivationToken.objects.select_for_update()
                    .get(pk=candidate.pk, token_hash=token_hash)
                )
                if (
                    activation.used_at is not None
                    or activation.revoked_at is not None
                    or activation.expires_at <= now
                ):
                    raise serializers.ValidationError({
                        "token": "This activation link is invalid, expired, used or revoked."
                    })

                if not activation_is_eligible(
                    user,
                    activation.purpose,
                    activation.hospital_id,
                    activation.hospital_membership_id,
                ):
                    raise serializers.ValidationError({
                        "token": "This activation link is invalid for this account."
                    })

                consumed = AccountActivationToken.objects.filter(
                    pk=activation.pk,
                    user=user,
                    purpose=activation.purpose,
                    hospital_id=activation.hospital_id,
                    hospital_membership_id=activation.hospital_membership_id,
                    used_at__isnull=True,
                    revoked_at__isnull=True,
                    expires_at__gt=now,
                ).update(used_at=now)
                if consumed != 1:
                    raise serializers.ValidationError({
                        "token": "This activation link is invalid, expired, used or revoked."
                    })

                user.set_password(serializer.validated_data["new_password"])
                user.is_active = True
                user.activation_required = False
                user.email_verified_at = now
                user.save(update_fields=["password", "is_active", "activation_required", "email_verified_at", "updated_at"])
                AccountActivationToken.objects.filter(
                    user=user,
                    purpose=activation.purpose,
                    used_at__isnull=True,
                    revoked_at__isnull=True,
                ).update(revoked_at=now)
        except (
            AccountActivationToken.DoesNotExist,
            DoctorProfile.DoesNotExist,
            Hospital.DoesNotExist,
            HospitalAdminMembership.DoesNotExist,
            User.DoesNotExist,
        ):
            raise serializers.ValidationError({
                "token": "This activation link is invalid, expired, used or revoked."
            })

        return Response({
            "success": True,
            "message": "Your account is activated. You can now sign in.",
            "account_type": activation.purpose,
        })


class PasswordResetRequestThrottle(SimpleRateThrottle):
    scope = "password_reset_request"

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        email = str(request.data.get("email", "")).strip().lower()
        if not ident:
            return None
        return self.cache_format % {
            "scope": self.scope,
            "ident": f"{ident}:{email}",
        }


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PasswordResetRequestThrottle]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(
                used_at=timezone.now()
            )
            raw_token = secrets.token_urlsafe(48)
            token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
            reset_token = PasswordResetToken.objects.create(
                user=user,
                token_hash=token_hash,
                expires_at=timezone.now()
                + timedelta(minutes=settings.PASSWORD_RESET_TOKEN_LIFETIME_MINUTES),
            )
            reset_url = (
                f"{settings.PASSWORD_RESET_FRONTEND_URL}/password-reset/confirm/"
                f"{raw_token}"
            )
            send_mail(
                subject="HealthNav password reset request",
                message=(
                    "A password reset was requested for your HealthNav account.\n\n"
                    f"Use this link to reset your password:\n{reset_url}\n\n"
                    f"This link expires in {settings.PASSWORD_RESET_TOKEN_LIFETIME_MINUTES} "
                    "minutes and can be used once.\n\n"
                    "If you did not request this change, ignore this email."
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )

        return Response(
            {
                "success": True,
                "message": (
                    "If an account exists for this email, password reset "
                    "instructions will be sent."
                ),
            }
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        raw_token = serializer.validated_data["token"]
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        now = timezone.now()

        try:
            with transaction.atomic():
                reset_token = (
                    PasswordResetToken.objects.select_for_update()
                    .select_related("user")
                    .get(token_hash=token_hash)
                )
                if (
                    reset_token.used_at is not None
                    or reset_token.expires_at <= now
                    or not reset_token.user.is_active
                ):
                    raise serializers.ValidationError(
                        {"token": "This password reset link is invalid or has expired."}
                    )

                user = reset_token.user
                user.set_password(serializer.validated_data["new_password"])
                user.save(update_fields=["password", "updated_at"])
                reset_token.used_at = now
                reset_token.save(update_fields=["used_at"])
                PasswordResetToken.objects.filter(
                    user=user,
                    used_at__isnull=True,
                ).update(used_at=now)

                for outstanding in OutstandingToken.objects.filter(user=user):
                    BlacklistedToken.objects.get_or_create(token=outstanding)
        except PasswordResetToken.DoesNotExist:
            raise serializers.ValidationError(
                {"token": "This password reset link is invalid or has expired."}
            )

        return Response(
            {
                "success": True,
                "message": "Your password has been reset. Please sign in again.",
            }
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        body_refresh = request.data.get("refresh")
        refresh_value = body_refresh or request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not body_refresh and refresh_value and not csrf_valid(request):
            return Response(
                {"success": False, "error": {"code": "csrf_failed", "message": "A valid CSRF token is required.", "details": None}},
                status=status.HTTP_403_FORBIDDEN,
            )
        if refresh_value:
            try:
                RefreshToken(refresh_value).blacklist()
            except TokenError:
                pass
        response = Response({"success": True, "message": "Logged out."})
        response.delete_cookie(settings.REFRESH_COOKIE_NAME, path="/api/v1/auth/")
        return response


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSummarySerializer(request.user).data)

    def patch(self, request):
        serializer = UserSummarySerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSummarySerializer(request.user).data)
