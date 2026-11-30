import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.accounts.models import User
from apps.hospitals.models import Department, Hospital
from common.validators import is_valid_phone_number
from .models import DoctorHospitalAffiliation, DoctorProfile


CURRENCY_PATTERN = re.compile(r"^[A-Z]{3}$")


def normalize_text(value):
    return " ".join(value.strip().split())


class StrictInputMixin:
    def to_internal_value(self, data):
        if hasattr(data, "keys"):
            unknown = set(data.keys()) - set(self.fields.keys())
            read_only = {
                name
                for name, field in self.fields.items()
                if field.read_only and name in data
            }
            if unknown:
                raise serializers.ValidationError(
                    {field: ["Unknown or protected field."] for field in sorted(unknown)}
                )
            if read_only:
                raise serializers.ValidationError(
                    {field: ["This field cannot be supplied by the requester."] for field in sorted(read_only)}
                )
        return super().to_internal_value(data)


class DoctorRegistrationSerializer(StrictInputMixin, serializers.Serializer):
    full_name = serializers.CharField(max_length=200)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    display_name = serializers.CharField(max_length=200, required=False)
    qualifications = serializers.CharField(max_length=500)
    specialization = serializers.CharField(max_length=150)
    experience_years = serializers.IntegerField(min_value=0, max_value=100, default=0)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    biography = serializers.CharField(required=False, allow_blank=True)
    languages = serializers.ListField(
        child=serializers.CharField(max_length=50),
        required=False,
        default=list,
        max_length=20,
    )
    consultation_fee = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=0,
        required=False,
        allow_null=True,
    )
    currency = serializers.CharField(max_length=3, required=False, default="INR")

    def validate_full_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Full name is required.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_phone(self, value):
        value = value.strip()
        if value and not is_valid_phone_number(value):
            raise serializers.ValidationError("Enter a valid phone number.")
        return value

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def validate_display_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Professional display name is required.")
        return value

    def validate_qualifications(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Qualifications are required.")
        return value

    def validate_specialization(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Specialization is required.")
        return value

    def validate_registration_number(self, value):
        return normalize_text(value) if value else ""

    def validate_biography(self, value):
        return normalize_text(value) if value else value

    def validate_languages(self, value):
        languages = [normalize_text(language) for language in value]
        if any(not language for language in languages):
            raise serializers.ValidationError("Languages cannot be blank.")
        if len({language.casefold() for language in languages}) != len(languages):
            raise serializers.ValidationError("Languages cannot contain duplicates.")
        return languages

    def validate_currency(self, value):
        value = value.strip().upper()
        if not CURRENCY_PATTERN.fullmatch(value):
            raise serializers.ValidationError("Currency must be a three-letter ISO code.")
        return value

    def validate(self, attrs):
        if not attrs.get("display_name"):
            attrs["display_name"] = attrs["full_name"]
        return attrs


class DoctorProfileSerializer(StrictInputMixin, serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "email",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "registration_number",
            "biography",
            "languages",
            "consultation_fee",
            "currency",
            "verification_status",
            "reviewed_at",
            "rejection_reason",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "email",
            "verification_status",
            "reviewed_at",
            "rejection_reason",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "registration_number": {"required": False, "allow_blank": True},
            "biography": {"required": False, "allow_blank": True},
            "languages": {"required": False},
            "consultation_fee": {"required": False, "allow_null": True, "min_value": 0},
            "currency": {"required": False},
        }

    def validate_display_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Professional display name is required.")
        return value

    def validate_qualifications(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Qualifications are required.")
        return value

    def validate_specialization(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Specialization is required.")
        return value

    def validate_experience_years(self, value):
        if not 0 <= value <= 100:
            raise serializers.ValidationError("Experience must be between 0 and 100 years.")
        return value

    def validate_registration_number(self, value):
        return normalize_text(value) if value else ""

    def validate_biography(self, value):
        return normalize_text(value) if value else value

    def validate_languages(self, value):
        if not isinstance(value, list) or len(value) > 20:
            raise serializers.ValidationError("Provide at most 20 languages as a list.")
        languages = [normalize_text(language) for language in value]
        if any(not language for language in languages):
            raise serializers.ValidationError("Languages cannot be blank.")
        if len({language.casefold() for language in languages}) != len(languages):
            raise serializers.ValidationError("Languages cannot contain duplicates.")
        return languages

    def validate_currency(self, value):
        value = value.strip().upper()
        if not CURRENCY_PATTERN.fullmatch(value):
            raise serializers.ValidationError("Currency must be a three-letter ISO code.")
        return value


class DoctorStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = DoctorProfile
        fields = ("id", "verification_status", "reviewed_at", "rejection_reason", "created_at", "updated_at")
        read_only_fields = fields


class DoctorAffiliationRequestSerializer(StrictInputMixin, serializers.ModelSerializer):
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = DoctorHospitalAffiliation
        fields = (
            "id",
            "hospital",
            "hospital_name",
            "city",
            "department",
            "department_name",
            "designation",
            "status",
            "requested_at",
            "reviewed_at",
            "rejection_reason",
            "is_active",
        )
        read_only_fields = (
            "id",
            "hospital_name",
            "city",
            "department_name",
            "status",
            "requested_at",
            "reviewed_at",
            "rejection_reason",
            "is_active",
        )
        extra_kwargs = {
            "department": {"required": False, "allow_null": True},
            "designation": {"required": False, "allow_blank": True},
        }

    def validate_hospital(self, hospital):
        if hospital.status != Hospital.Status.APPROVED:
            raise serializers.ValidationError("Affiliation requests can only target approved hospitals.")
        return hospital

    def validate_department(self, department):
        if department is None:
            return None
        hospital = self.initial_data.get("hospital")
        if str(department.hospital_id) != str(hospital) or not department.is_active:
            raise serializers.ValidationError("Select an active department belonging to the target hospital.")
        return department

    def validate_designation(self, value):
        return normalize_text(value) if value else ""


class DoctorAffiliationSerializer(serializers.ModelSerializer):
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = DoctorHospitalAffiliation
        fields = (
            "id",
            "hospital_id",
            "hospital_name",
            "city",
            "department_id",
            "department_name",
            "designation",
            "status",
            "requested_at",
            "reviewed_at",
            "rejection_reason",
            "is_active",
        )
        read_only_fields = fields


class HospitalAffiliationRequestSerializer(serializers.ModelSerializer):
    doctor_id = serializers.IntegerField(read_only=True)
    doctor_name = serializers.CharField(source="doctor.display_name", read_only=True)
    doctor_email = serializers.EmailField(source="doctor.user.email", read_only=True)
    doctor_phone = serializers.CharField(source="doctor.user.phone", read_only=True)
    qualifications = serializers.CharField(source="doctor.qualifications", read_only=True)
    specialization = serializers.CharField(source="doctor.specialization", read_only=True)
    experience_years = serializers.IntegerField(source="doctor.experience_years", read_only=True)
    registration_number = serializers.CharField(source="doctor.registration_number", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = DoctorHospitalAffiliation
        fields = (
            "id",
            "doctor_id",
            "doctor_name",
            "doctor_email",
            "doctor_phone",
            "qualifications",
            "specialization",
            "experience_years",
            "registration_number",
            "department_id",
            "department_name",
            "designation",
            "status",
            "requested_at",
            "reviewed_at",
            "reviewed_by_id",
            "rejection_reason",
        )
        read_only_fields = fields


class HospitalDoctorSerializer(serializers.ModelSerializer):
    department_name = serializers.SerializerMethodField()
    designation = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "consultation_fee",
            "currency",
            "department_name",
            "designation",
        )

    def get_department_name(self, doctor):
        affiliation = doctor.hospital_affiliations[0]
        return affiliation.department.name if affiliation.department else None

    def get_designation(self, doctor):
        return doctor.hospital_affiliations[0].designation


class PublicDoctorAffiliationSerializer(serializers.ModelSerializer):
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = DoctorHospitalAffiliation
        fields = ("hospital_id", "hospital_name", "city", "department_name", "designation")


class PublicDoctorSerializer(serializers.ModelSerializer):
    affiliations = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "biography",
            "languages",
            "consultation_fee",
            "currency",
            "affiliations",
        )

    def get_affiliations(self, doctor):
        affiliations = getattr(doctor, "public_affiliations", None)
        if affiliations is None:
            affiliations = doctor.affiliations.filter(
                status=DoctorHospitalAffiliation.Status.APPROVED,
                is_active=True,
                hospital__status=Hospital.Status.APPROVED,
            ).select_related("hospital", "department")
        return PublicDoctorAffiliationSerializer(affiliations, many=True).data


class PlatformDoctorSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    verification_events = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "email",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "registration_number",
            "biography",
            "languages",
            "consultation_fee",
            "currency",
            "verification_status",
            "reviewed_at",
            "reviewed_by_id",
            "rejection_reason",
            "verification_events",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_verification_events(self, doctor):
        return [
            {
                "previous_status": event.previous_status or None,
                "new_status": event.new_status,
                "reason": event.reason,
                "actor_id": event.actor_id,
                "created_at": event.created_at,
            }
            for event in doctor.verification_events.all()
        ]


class DoctorDecisionSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate(self, attrs):
        reason = attrs.get("reason", "").strip()
        attrs["reason"] = reason
        if self.context.get("require_reason") and not reason:
            raise serializers.ValidationError({"reason": "A reason is required for rejection."})
        return attrs
