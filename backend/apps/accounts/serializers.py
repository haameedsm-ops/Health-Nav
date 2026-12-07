from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.hospitals.models import HospitalAdminMembership
from common.validators import is_valid_phone_number
from .models import User
from .roles import active_roles


class PatientRegistrationSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=200)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)

    def validate_full_name(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Full name is required.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def validate_phone(self, value):
        value = value.strip()
        if value and not is_valid_phone_number(value):
            raise serializers.ValidationError("Enter a valid phone number.")
        return value


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        email = attrs["email"].strip().lower()
        pending_activation = User.objects.filter(
            email__iexact=email,
            activation_required=True,
        ).first()
        if pending_activation:
            raise serializers.ValidationError({
                "detail": "This account requires activation. Use the approval activation link sent to your email."
            })
        user = authenticate(
            request=self.context.get("request"),
            username=email,
            password=attrs["password"],
        )
        if not user:
            raise serializers.ValidationError({"detail": "Invalid email or password."})
        if not user.is_active:
            raise serializers.ValidationError({"detail": "This account is inactive."})
        attrs["user"] = user
        return attrs


class AccountActivationConfirmSerializer(serializers.Serializer):
    token = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["new_password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)

    def validate_email(self, value):
        return value.strip().lower()


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match."}
            )
        try:
            validate_password(attrs["new_password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                {"new_password": list(exc.messages)}
            )
        return attrs


class UserSummarySerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField()
    hospital_memberships = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "full_name",
            "email",
            "phone",
            "is_active",
            "email_verified_at",
            "activation_required",
            "roles",
            "hospital_memberships",
        )
        read_only_fields = (
            "id",
            "email",
            "is_active",
            "email_verified_at",
            "activation_required",
            "roles",
            "hospital_memberships",
        )

    def get_roles(self, obj):
        return active_roles(obj)

    def get_hospital_memberships(self, obj):
        user = obj
        memberships = HospitalAdminMembership.objects.filter(
            user=user,
            status=HospitalAdminMembership.Status.ACTIVE,
        ).select_related("hospital")
        return [
            {
                "hospital_id": membership.hospital_id,
                "hospital_name": membership.hospital.name,
                "status": membership.status,
                "hospital_status": membership.hospital.status,
            }
            for membership in memberships
        ]
