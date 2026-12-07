import re
from datetime import datetime

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Exists, OuterRef
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import User
from apps.hospitals.models import Department, Hospital, HospitalAdminMembership
from common.private_documents import validate_private_verification_document
from common.validators import is_valid_phone_number
from .models import (
    DoctorHospitalInvitation,
    DoctorListingClaim,
    DoctorListingClaimEvent,
    DoctorHospitalAffiliation,
    DoctorProfile,
    HospitalDoctorListing,
    DoctorVerificationDocument,
    DoctorVerificationEvent,
)


CURRENCY_PATTERN = re.compile(r"^[A-Z]{3}$")
TIME_PATTERN = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")
MAX_VERIFICATION_DOCUMENT_SIZE = 10 * 1024 * 1024
MAX_VERIFICATION_DOCUMENTS = 10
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


def normalize_registration_number(value):
    if not value:
        return ""
    return "".join(character for character in value.upper() if character.isalnum())


class DoctorRegistrationSerializer(StrictInputMixin, serializers.Serializer):
    full_name = serializers.CharField(max_length=200)
    email = serializers.EmailField(max_length=254)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    display_name = serializers.CharField(max_length=200, required=False)
    qualifications = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    specialization = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    experience_years = serializers.IntegerField(min_value=0, max_value=100, default=0)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    professional_category = serializers.ChoiceField(
        choices=DoctorProfile.ProfessionalCategory.choices,
        required=False,
        allow_blank=True,
    )
    issuing_council = serializers.CharField(max_length=255, required=False, allow_blank=True)
    registration_date = serializers.DateField(required=False, allow_null=True)
    registration_document = serializers.FileField(required=False, write_only=True)
    qualification_document = serializers.FileField(required=False, write_only=True)
    other_documents = serializers.ListField(
        child=serializers.FileField(),
        required=False,
        write_only=True,
        max_length=8,
    )
    biography = serializers.CharField(required=False, allow_blank=True)
    practice_city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    practice_state = serializers.CharField(max_length=100, required=False, allow_blank=True)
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

    def validate_display_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Professional display name is required.")
        return value

    def validate_qualifications(self, value):
        return normalize_text(value) if value else ""

    def validate_specialization(self, value):
        return normalize_text(value) if value else ""

    def validate_registration_number(self, value):
        return normalize_text(value) if value else ""

    def validate_biography(self, value):
        return normalize_text(value) if value else value

    def validate_practice_city(self, value):
        return normalize_text(value) if value else ""

    def validate_practice_state(self, value):
        return normalize_text(value) if value else ""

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

    def validate_registration_date(self, value):
        if value and value > timezone.localdate():
            raise serializers.ValidationError("Registration date cannot be in the future.")
        return value

    def validate(self, attrs):
        if not attrs.get("display_name"):
            attrs["display_name"] = attrs["full_name"]

        professional_keys = (
            "professional_category",
            "qualifications",
            "registration_number",
            "issuing_council",
        )
        professional_payload = any(attrs.get(key) not in (None, "") for key in professional_keys)
        if professional_payload:
            for key, label in (
                ("professional_category", "Professional category"),
                ("qualifications", "Qualifications"),
                ("registration_number", "Professional registration number"),
                ("issuing_council", "Issuing council or authority"),
            ):
                if not attrs.get(key):
                    raise serializers.ValidationError({key: f"{label} is required when submitting professional credentials."})
        return attrs


class ProfessionalVerificationSubmissionSerializer(StrictInputMixin, serializers.Serializer):
    professional_category = serializers.ChoiceField(choices=DoctorProfile.ProfessionalCategory.choices)
    display_name = serializers.CharField(max_length=200)
    qualifications = serializers.CharField(max_length=500)
    specialization = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    registration_number = serializers.CharField(max_length=100)
    issuing_council = serializers.CharField(max_length=255)
    registration_date = serializers.DateField(required=False, allow_null=True)

    def validate_display_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Professional name is required.")
        return value

    def validate_qualifications(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Qualification is required.")
        return value

    def validate_specialization(self, value):
        return normalize_text(value) if value else ""

    def validate_registration_number(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Professional registration number is required.")
        normalized = normalize_registration_number(value)
        doctor = self.context.get("doctor")
        duplicate_profiles = DoctorProfile.objects.filter(normalized_registration_number=normalized)
        if doctor:
            duplicate_profiles = duplicate_profiles.exclude(pk=doctor.pk)
        if duplicate_profiles.exists():
            raise serializers.ValidationError("A doctor account with this professional registration number already exists.")
        return value

    def validate_issuing_council(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Issuing council or authority is required.")
        return value

    def validate_registration_date(self, value):
        if value and value > timezone.localdate():
            raise serializers.ValidationError("Registration date cannot be in the future.")
        return value


class DoctorVerificationDocumentUploadSerializer(StrictInputMixin, serializers.Serializer):
    document_type = serializers.ChoiceField(choices=DoctorVerificationDocument.DocumentType.choices)
    file = serializers.FileField(write_only=True)

    def validate_file(self, value):
        validate_private_verification_document(value, MAX_VERIFICATION_DOCUMENT_SIZE)
        return value

    def validate(self, attrs):
        doctor = self.context["doctor"]
        if doctor.verification_documents.count() >= MAX_VERIFICATION_DOCUMENTS:
            raise serializers.ValidationError(
                {"file": "A maximum of 10 supporting documents can be submitted."}
            )
        return attrs


class DoctorVerificationDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = DoctorVerificationDocument
        fields = ("id", "document_type", "original_filename", "content_type", "created_at")
        read_only_fields = fields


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
            "professional_category",
            "issuing_council",
            "registration_date",
            "biography",
            "languages",
            "practice_city",
            "practice_state",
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
            "display_name",
            "qualifications",
            "specialization",
            "registration_number",
            "professional_category",
            "issuing_council",
            "registration_date",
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
            "practice_city": {"required": False, "allow_blank": True},
            "practice_state": {"required": False, "allow_blank": True},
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

    def validate_practice_city(self, value):
        return normalize_text(value) if value else ""

    def validate_practice_state(self, value):
        return normalize_text(value) if value else ""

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
    verification_documents = serializers.SerializerMethodField()
    verification_events = serializers.SerializerMethodField()
    requested_information = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "registration_number",
            "professional_category",
            "issuing_council",
            "registration_date",
            "verification_status",
            "public_profile_visible",
            "reviewed_at",
            "rejection_reason",
            "requested_information",
            "verification_documents",
            "verification_events",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_verification_documents(self, obj):
        return DoctorVerificationDocumentSerializer(
            obj.verification_documents.all(),
            many=True,
        ).data

    def get_verification_events(self, obj):
        return [
            {
                "previous_status": event.previous_status or None,
                "new_status": event.new_status,
                "reason": event.reason,
                "created_at": event.created_at,
            }
            for event in obj.verification_events.all()
        ]

    def get_requested_information(self, obj):
        event = obj.verification_events.first()
        if event and event.new_status == DoctorProfile.VerificationStatus.NEEDS_INFORMATION:
            return event.reason
        return ""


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


class DoctorHospitalInvitationCreateSerializer(StrictInputMixin, serializers.Serializer):
    doctor = serializers.IntegerField(min_value=1)
    department = serializers.IntegerField(required=False, allow_null=True)
    designation = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    message = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")

    def validate_designation(self, value):
        return normalize_text(value) if value else ""

    def validate_message(self, value):
        return normalize_text(value) if value else ""


class DoctorHospitalInvitationSerializer(serializers.ModelSerializer):
    doctor_id = serializers.IntegerField(read_only=True)
    doctor_name = serializers.CharField(source="doctor.display_name", read_only=True)
    doctor_email = serializers.CharField(source="doctor.user.email", read_only=True)
    qualifications = serializers.CharField(source="doctor.qualifications", read_only=True)
    specialization = serializers.CharField(source="doctor.specialization", read_only=True)
    experience_years = serializers.IntegerField(source="doctor.experience_years", read_only=True)
    registration_number = serializers.CharField(source="doctor.registration_number", read_only=True)
    verification_status = serializers.CharField(source="doctor.verification_status", read_only=True)
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    hospital_city = serializers.CharField(source="hospital.city", read_only=True)
    hospital_state = serializers.CharField(source="hospital.state", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = DoctorHospitalInvitation
        fields = (
            "id", "doctor_id", "doctor_name", "doctor_email", "qualifications",
            "specialization", "experience_years", "registration_number",
            "verification_status", "hospital_id", "hospital_name", "hospital_city",
            "hospital_state", "department_id", "department_name", "designation",
            "message", "status", "expires_at", "responded_at", "response_reason",
            "cancelled_at", "created_at", "updated_at",
        )
        read_only_fields = fields


class DoctorAffiliationSerializer(serializers.ModelSerializer):
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)
    ending_requested_by_doctor = serializers.SerializerMethodField()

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
            "ending_requested_by_id",
            "ending_requested_at",
            "ending_reason",
            "ending_resolved_by_id",
            "ending_resolved_at",
            "ending_requested_by_doctor",
            "is_active",
        )
        read_only_fields = fields

    def get_ending_requested_by_doctor(self, affiliation):
        return affiliation.ending_requested_by_id == affiliation.doctor.user_id


class HospitalAffiliationRequestSerializer(serializers.ModelSerializer):
    doctor_id = serializers.IntegerField(read_only=True)
    doctor_name = serializers.CharField(source="doctor.display_name", read_only=True)
    qualifications = serializers.CharField(source="doctor.qualifications", read_only=True)
    specialization = serializers.CharField(source="doctor.specialization", read_only=True)
    experience_years = serializers.IntegerField(source="doctor.experience_years", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)
    ending_requested_by_doctor = serializers.SerializerMethodField()

    class Meta:
        model = DoctorHospitalAffiliation
        fields = (
            "id",
            "doctor_id",
            "doctor_name",
            "qualifications",
            "specialization",
            "experience_years",
            "department_id",
            "department_name",
            "designation",
            "status",
            "requested_at",
            "reviewed_at",
            "reviewed_by_id",
            "rejection_reason",
            "ending_requested_by_id",
            "ending_requested_at",
            "ending_reason",
            "ending_resolved_by_id",
            "ending_resolved_at",
            "ending_requested_by_doctor",
        )
        read_only_fields = fields

    def get_ending_requested_by_doctor(self, affiliation):
        return affiliation.ending_requested_by_id == affiliation.doctor.user_id


class HospitalAdminAffiliationRequestSerializer(HospitalAffiliationRequestSerializer):
    doctor_email = serializers.EmailField(source="doctor.user.email", read_only=True)
    doctor_phone = serializers.CharField(source="doctor.user.phone", read_only=True, allow_blank=True)

    class Meta(HospitalAffiliationRequestSerializer.Meta):
        fields = HospitalAffiliationRequestSerializer.Meta.fields + (
            "doctor_email",
            "doctor_phone",
        )

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        view = self.context.get("view")
        hospital_id = getattr(view, "kwargs", {}).get("hospital_id")
        if hospital_id is None:
            hospital_id = getattr(self.instance, "hospital_id", None)
        if not request or not request.user.is_authenticated or not HospitalAdminMembership.objects.filter(
            user=request.user,
            hospital_id=hospital_id,
            status=HospitalAdminMembership.Status.ACTIVE,
        ).exists():
            fields.pop("doctor_email", None)
            fields.pop("doctor_phone", None)
        return fields


class HospitalDoctorSerializer(serializers.ModelSerializer):
    department_name = serializers.SerializerMethodField()
    designation = serializers.SerializerMethodField()
    credential_verified = serializers.SerializerMethodField()
    affiliation_id = serializers.SerializerMethodField()
    affiliation_status = serializers.SerializerMethodField()
    ending_requested_by_doctor = serializers.SerializerMethodField()
    ending_reason = serializers.SerializerMethodField()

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
            "credential_verified",
            "affiliation_id",
            "affiliation_status",
            "ending_requested_by_doctor",
            "ending_reason",
        )

    def get_department_name(self, doctor):
        affiliation = doctor.hospital_affiliations[0]
        return affiliation.department.name if affiliation.department else None

    def get_designation(self, doctor):
        return doctor.hospital_affiliations[0].designation

    def get_credential_verified(self, doctor):
        return doctor.verification_status == DoctorProfile.VerificationStatus.APPROVED

    def get_affiliation_id(self, doctor):
        return doctor.hospital_affiliations[0].pk

    def get_affiliation_status(self, doctor):
        return doctor.hospital_affiliations[0].status

    def get_ending_requested_by_doctor(self, doctor):
        affiliation = doctor.hospital_affiliations[0]
        return affiliation.ending_requested_by_id == affiliation.doctor.user_id

    def get_ending_reason(self, doctor):
        return doctor.hospital_affiliations[0].ending_reason


class HospitalDoctorDirectorySerializer(serializers.ModelSerializer):
    credential_verified = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "credential_verified",
        )

    def get_credential_verified(self, doctor):
        return bool(
            doctor.verification_status == DoctorProfile.VerificationStatus.APPROVED
            and doctor.is_active
            and doctor.user.is_active
            and not doctor.user.activation_required
            and doctor.public_profile_visible
        )


class PublicDoctorAffiliationSerializer(serializers.ModelSerializer):
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)
    status_label = serializers.SerializerMethodField()

    class Meta:
        model = DoctorHospitalAffiliation
        fields = (
            "hospital_id",
            "hospital_name",
            "city",
            "department_name",
            "designation",
            "status",
            "status_label",
        )

    def get_status_label(self, affiliation):
        labels = {
            DoctorHospitalAffiliation.Status.APPROVED: "Approved affiliation",
            DoctorHospitalAffiliation.Status.ENDING_REQUESTED: "Affiliation ending requested",
            DoctorHospitalAffiliation.Status.ENDING_DISPUTED: "Affiliation under review",
        }
        return labels[affiliation.status]


class PublicDoctorSerializer(serializers.ModelSerializer):
    affiliations = serializers.SerializerMethodField()
    hospital_listings = serializers.SerializerMethodField()
    credential_verified = serializers.SerializerMethodField()
    credential_under_review = serializers.SerializerMethodField()
    fee_source = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "display_name",
            "professional_category",
            "qualifications",
            "specialization",
            "experience_years",
            "biography",
            "languages",
            "practice_city",
            "practice_state",
            "consultation_fee",
            "currency",
            "credential_verified",
            "credential_under_review",
            "fee_source",
            "affiliations",
            "hospital_listings",
        )

    def get_credential_verified(self, doctor):
        return bool(
            doctor.verification_status == DoctorProfile.VerificationStatus.APPROVED
            and doctor.is_active
            and doctor.user.is_active
            and not doctor.user.activation_required
            and doctor.public_profile_visible
        )

    def get_credential_under_review(self, doctor):
        return doctor.verification_status == DoctorProfile.VerificationStatus.RESUBMITTED

    def get_fee_source(self, doctor):
        return "doctor"

    def get_affiliations(self, doctor):
        affiliations = getattr(doctor, "public_affiliations", None)
        if affiliations is None:
            affiliations = doctor.affiliations.filter(
                status__in=(
                    DoctorHospitalAffiliation.Status.APPROVED,
                    DoctorHospitalAffiliation.Status.ENDING_REQUESTED,
                    DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
                ),
                is_active=True,
                hospital__status=Hospital.Status.APPROVED,
            ).select_related("hospital", "department")
        return PublicDoctorAffiliationSerializer(affiliations, many=True).data

    def get_hospital_listings(self, doctor):
        listings = getattr(doctor, "public_hospital_listings", None)
        if listings is None:
            approved_affiliation = DoctorHospitalAffiliation.objects.filter(
                doctor_id=doctor.pk,
                hospital_id=OuterRef("hospital_id"),
                status=DoctorHospitalAffiliation.Status.APPROVED,
                is_active=True,
                hospital__status=Hospital.Status.APPROVED,
            )
            listings = doctor.hospital_listings.filter(
                is_active=True,
                hospital__status=Hospital.Status.APPROVED,
                linked_doctor__verification_status=DoctorProfile.VerificationStatus.APPROVED,
                linked_doctor__is_active=True,
                linked_doctor__user__is_active=True,
                linked_doctor__user__activation_required=False,
                linked_doctor__public_profile_visible=True,
            ).filter(
                Exists(approved_affiliation)
            ).select_related("hospital", "department")
        return PublicHospitalDoctorListingSerializer(listings, many=True).data


class HospitalDoctorListingSerializer(StrictInputMixin, serializers.ModelSerializer):
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)
    linked_doctor_id = serializers.IntegerField(read_only=True)
    is_claimed = serializers.SerializerMethodField()
    credential_verified = serializers.SerializerMethodField()
    reason = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=2000,
        write_only=True,
    )

    class Meta:
        model = HospitalDoctorListing
        fields = (
            "id",
            "hospital_name",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "department",
            "department_name",
            "designation",
            "consultation_fee",
            "currency",
            "languages",
            "schedule",
            "linked_doctor_id",
            "is_claimed",
            "credential_verified",
            "is_active",
            "reason",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "hospital_name",
            "department_name",
            "linked_doctor_id",
            "is_claimed",
            "credential_verified",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "qualifications": {"required": False, "allow_blank": True},
            "specialization": {"required": False, "allow_blank": True},
            "experience_years": {"required": False, "min_value": 0, "max_value": 100},
            "department": {"required": False, "allow_null": True},
            "designation": {"required": False, "allow_blank": True},
            "consultation_fee": {"required": False, "allow_null": True, "min_value": 0},
            "currency": {"required": False},
            "languages": {"required": False},
            "schedule": {"required": False},
            "is_active": {"required": False},
        }

    def get_is_claimed(self, listing):
        return listing.linked_doctor_id is not None

    def get_credential_verified(self, listing):
        return bool(
            listing.linked_doctor_id
            and listing.linked_doctor.is_active
            and listing.linked_doctor.user.is_active
            and listing.linked_doctor.verification_status == DoctorProfile.VerificationStatus.APPROVED
        )

    def validate_display_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Doctor name is required.")
        return value

    def validate_designation(self, value):
        return normalize_text(value) if value else ""

    def validate_currency(self, value):
        value = value.strip().upper()
        if not CURRENCY_PATTERN.fullmatch(value):
            raise serializers.ValidationError("Currency must be a three-letter ISO code.")
        return value

    def validate_languages(self, value):
        if not isinstance(value, list) or len(value) > 20:
            raise serializers.ValidationError("Provide at most 20 languages as a list.")
        if any(not isinstance(language, str) for language in value):
            raise serializers.ValidationError("Languages must be text values.")
        languages = [normalize_text(language) for language in value]
        if any(not language for language in languages):
            raise serializers.ValidationError("Languages cannot be blank.")
        if len({language.casefold() for language in languages}) != len(languages):
            raise serializers.ValidationError("Languages cannot contain duplicates.")
        if any(len(language) > 50 for language in languages):
            raise serializers.ValidationError("Language names cannot exceed 50 characters.")
        return languages

    def validate_schedule(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Schedule must be a list of weekday time slots.")
        if len(value) > 28:
            raise serializers.ValidationError("A schedule can contain no more than 28 time slots.")
        day_names = {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}
        normalized = []
        parsed_slots = []
        for index, slot in enumerate(value):
            if not isinstance(slot, dict) or set(slot) != {"day", "start", "end"}:
                raise serializers.ValidationError(
                    {index: "Each slot must contain exactly day, start, and end."}
                )
            day = slot["day"]
            if not isinstance(day, str) or day.strip().lower() not in day_names:
                raise serializers.ValidationError({index: "Choose a valid weekday."})
            if not isinstance(slot["start"], str) or not TIME_PATTERN.fullmatch(slot["start"]):
                raise serializers.ValidationError({index: "Start and end must use 24-hour HH:MM time."})
            if not isinstance(slot["end"], str) or not TIME_PATTERN.fullmatch(slot["end"]):
                raise serializers.ValidationError({index: "Start and end must use 24-hour HH:MM time."})
            try:
                start = datetime.strptime(slot["start"], "%H:%M").time()
                end = datetime.strptime(slot["end"], "%H:%M").time()
            except (TypeError, ValueError):
                raise serializers.ValidationError({index: "Start and end must use 24-hour HH:MM time."})
            if start >= end:
                raise serializers.ValidationError({index: "Slot end must be later than slot start."})
            normalized.append(
                {"day": day.strip().lower(), "start": start.strftime("%H:%M"), "end": end.strftime("%H:%M")}
            )
            parsed_slots.append((day.strip().lower(), start, end))
        for index, (day, start, end) in enumerate(parsed_slots):
            for other_day, other_start, other_end in parsed_slots[index + 1:]:
                if day == other_day and start < other_end and other_start < end:
                    raise serializers.ValidationError("Schedule slots for the same day cannot overlap.")
        return normalized

    def validate_department(self, department):
        hospital = self.context.get("hospital") or getattr(self.instance, "hospital", None)
        if department and (
            hospital is None or department.hospital_id != hospital.pk or not department.is_active
        ):
            raise serializers.ValidationError("Choose an active department belonging to this hospital.")
        return department


class PublicHospitalDoctorListingSerializer(serializers.ModelSerializer):
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)
    is_claimed = serializers.SerializerMethodField()
    credential_verified = serializers.SerializerMethodField()
    credential_under_review = serializers.SerializerMethodField()
    doctor_profile_id = serializers.SerializerMethodField()
    fee_source = serializers.SerializerMethodField()

    class Meta:
        model = HospitalDoctorListing
        fields = (
            "id",
            "hospital_id",
            "hospital_name",
            "city",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "department_name",
            "designation",
            "consultation_fee",
            "currency",
            "languages",
            "fee_source",
            "schedule",
            "is_claimed",
            "credential_verified",
            "credential_under_review",
            "doctor_profile_id",
        )

    def get_is_claimed(self, listing):
        return listing.linked_doctor_id is not None

    def get_credential_verified(self, listing):
        return bool(
            listing.linked_doctor_id
            and listing.linked_doctor.is_active
            and listing.linked_doctor.user.is_active
            and not listing.linked_doctor.user.activation_required
            and listing.linked_doctor.public_profile_visible
            and listing.linked_doctor.verification_status == DoctorProfile.VerificationStatus.APPROVED
        )

    def get_credential_under_review(self, listing):
        return bool(
            listing.linked_doctor_id
            and listing.linked_doctor.public_profile_visible
            and listing.linked_doctor.verification_status == DoctorProfile.VerificationStatus.RESUBMITTED
            and listing.linked_doctor.is_active
            and listing.linked_doctor.user.is_active
            and not listing.linked_doctor.user.activation_required
        )

    def get_doctor_profile_id(self, listing):
        doctor = listing.linked_doctor
        if doctor and (
            doctor.verification_status == DoctorProfile.VerificationStatus.APPROVED
            or (
                doctor.verification_status == DoctorProfile.VerificationStatus.RESUBMITTED
                and doctor.public_profile_visible
            )
        ) and (
            doctor.is_active
            and doctor.user.is_active
            and not doctor.user.activation_required
            and doctor.public_profile_visible
        ):
            return doctor.pk
        return None

    def get_fee_source(self, listing):
        return "hospital"


class DoctorListingClaimEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = DoctorListingClaimEvent
        fields = ("previous_status", "new_status", "hospital_decision", "reason", "created_at")
        read_only_fields = fields


class DoctorListingClaimSerializer(serializers.ModelSerializer):
    listing_id = serializers.IntegerField(read_only=True)
    previous_claim_id = serializers.IntegerField(read_only=True)
    listing_name = serializers.CharField(source="listing.display_name", read_only=True)
    hospital_id = serializers.IntegerField(source="listing.hospital_id", read_only=True)
    hospital_name = serializers.CharField(source="listing.hospital.name", read_only=True)
    city = serializers.CharField(source="listing.hospital.city", read_only=True)
    events = DoctorListingClaimEventSerializer(many=True, read_only=True)

    class Meta:
        model = DoctorListingClaim
        fields = (
            "id",
            "listing_id",
            "previous_claim_id",
            "listing_name",
            "hospital_id",
            "hospital_name",
            "city",
            "status",
            "claim_reason",
            "hospital_decision",
            "hospital_decision_reason",
            "dispute_reason",
            "resolution_reason",
            "created_at",
            "updated_at",
            "events",
        )
        read_only_fields = fields


class DoctorListingClaimCreateSerializer(StrictInputMixin, serializers.Serializer):
    listing = serializers.PrimaryKeyRelatedField(
        queryset=HospitalDoctorListing.objects.filter(
            is_active=True,
            hospital__status=Hospital.Status.APPROVED,
        )
    )
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate_reason(self, value):
        return value.strip()


class DoctorListingClaimResubmitSerializer(StrictInputMixin, serializers.Serializer):
    reason = serializers.CharField(required=True, allow_blank=False, max_length=2000)

    def validate_reason(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Provide a reason for resubmitting this claim.")
        return value


class DoctorListingClaimDisputeResolutionSerializer(StrictInputMixin, serializers.Serializer):
    decision = serializers.ChoiceField(
        choices=(
            DoctorListingClaim.Status.APPROVED,
            DoctorListingClaim.Status.REJECTED,
        )
    )
    reason = serializers.CharField(max_length=2000, allow_blank=False)

    def validate_reason(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("A resolution reason is required.")
        return value


class AffiliationEndingRequestSerializer(StrictInputMixin, serializers.Serializer):
    reason = serializers.CharField(max_length=2000, allow_blank=False)

    def validate_reason(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Provide a reason for ending this affiliation.")
        return value


class AffiliationEndingResponseSerializer(StrictInputMixin, serializers.Serializer):
    action = serializers.ChoiceField(choices=("confirm", "dispute"))
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate(self, attrs):
        attrs["reason"] = attrs.get("reason", "").strip()
        if attrs["action"] == "dispute" and not attrs["reason"]:
            raise serializers.ValidationError({"reason": "Provide a reason for disputing the ending request."})
        return attrs


class AffiliationEndingResolutionSerializer(StrictInputMixin, serializers.Serializer):
    action = serializers.ChoiceField(choices=("end", "maintain"))
    reason = serializers.CharField(max_length=2000, allow_blank=False)

    def validate_reason(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("A resolution reason is required.")
        return value


class HospitalDoctorListingClaimSerializer(DoctorListingClaimSerializer):
    doctor_id = serializers.IntegerField(read_only=True)
    doctor_name = serializers.CharField(source="doctor.display_name", read_only=True)
    qualifications = serializers.CharField(source="doctor.qualifications", read_only=True)
    specialization = serializers.CharField(source="doctor.specialization", read_only=True)
    credential_verified = serializers.SerializerMethodField()

    class Meta(DoctorListingClaimSerializer.Meta):
        fields = DoctorListingClaimSerializer.Meta.fields + (
            "doctor_id",
            "doctor_name",
            "qualifications",
            "specialization",
            "credential_verified",
        )

    def get_credential_verified(self, claim):
        return claim.doctor.verification_status == DoctorProfile.VerificationStatus.APPROVED


class PlatformDoctorListingClaimSerializer(HospitalDoctorListingClaimSerializer):
    disputed_by_id = serializers.IntegerField(read_only=True)
    disputed_at = serializers.DateTimeField(read_only=True)
    resolved_by_id = serializers.IntegerField(read_only=True)
    resolved_at = serializers.DateTimeField(read_only=True)

    class Meta(HospitalDoctorListingClaimSerializer.Meta):
        fields = HospitalDoctorListingClaimSerializer.Meta.fields + (
            "disputed_by_id",
            "disputed_at",
            "resolved_by_id",
            "resolved_at",
        )


class PlatformDoctorSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    activation_required = serializers.BooleanField(source="user.activation_required", read_only=True)
    verification_events = serializers.SerializerMethodField()
    verification_documents = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = (
            "id",
            "email",
            "activation_required",
            "display_name",
            "qualifications",
            "specialization",
            "experience_years",
            "registration_number",
            "professional_category",
            "issuing_council",
            "registration_date",
            "biography",
            "languages",
            "consultation_fee",
            "currency",
            "verification_status",
            "reviewed_at",
            "reviewed_by_id",
            "rejection_reason",
            "verification_events",
            "verification_documents",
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

    def get_verification_documents(self, doctor):
        return DoctorVerificationDocumentSerializer(
            doctor.verification_documents.all(),
            many=True,
        ).data


class DoctorDecisionSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate(self, attrs):
        reason = attrs.get("reason", "").strip()
        attrs["reason"] = reason
        if self.context.get("require_reason") and not reason:
            raise serializers.ValidationError({"reason": "A clear review reason is required."})
        return attrs
