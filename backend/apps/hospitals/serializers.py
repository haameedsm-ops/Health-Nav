from datetime import date

from rest_framework import serializers

from apps.accounts.activation import activation_is_eligible
from apps.accounts.models import User
from common.private_documents import (
    VERIFICATION_DOCUMENT_CONTENT_TYPES,
    validate_private_verification_document,
)
from common.validators import is_valid_phone_number
from .exceptions import ConflictError
from .models import (
    Hospital,
    HospitalAdminMembership,
    HospitalApplicationDocument,
    HospitalStatusEvent,
)


MAX_HOSPITAL_DOCUMENT_SIZE = 10 * 1024 * 1024
MAX_HOSPITAL_DOCUMENTS = 10


def normalize_text(value):
    return " ".join(value.strip().split())


class HospitalRegistrationSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(max_length=200, required=False, write_only=True)
    email = serializers.EmailField(max_length=254, required=False, write_only=True)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, write_only=True)
    authorized_representative = serializers.BooleanField(write_only=True)
    registration_document = serializers.FileField(write_only=True)
    postal_code = serializers.CharField(max_length=6)
    registration_number = serializers.CharField(
        required=True,
        allow_blank=False,
        allow_null=False,
        max_length=100,
        validators=[],
    )

    class Meta:
        model = Hospital
        fields = (
            "id",
            "name",
            "hospital_type",
            "registration_number",
            "registration_type",
            "established_year",
            "description",
            "website",
            "address",
            "city",
            "state",
            "postal_code",
            "contact_email",
            "contact_phone",
            "full_name",
            "email",
            "phone",
            "authorized_representative",
            "registration_document",
        )
        read_only_fields = ("id",)
        extra_kwargs = {
            "registration_number": {"required": True, "allow_blank": False, "allow_null": False},
            "registration_type": {"required": True, "allow_blank": False},
            "established_year": {"required": False, "allow_null": True},
            "description": {"required": False, "allow_blank": True},
            "website": {"required": False, "allow_blank": True},
        }

    def to_internal_value(self, data):
        if not hasattr(data, "keys"):
            return super().to_internal_value(data)
        unknown = set(data.keys()) - set(self.fields.keys())
        read_only = {
            field_name
            for field_name, field in self.fields.items()
            if field.read_only and field_name in data
        }
        if unknown:
            raise serializers.ValidationError(
                {field: ["Unknown or protected field."] for field in sorted(unknown)}
            )
        if read_only:
            raise serializers.ValidationError(
                {field: ["This field cannot be supplied by the applicant."] for field in sorted(read_only)}
            )
        return super().to_internal_value(data)

    def validate_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Hospital name is required.")
        return value

    def validate_hospital_type(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Hospital type is required.")
        return value

    def validate_address(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Hospital address is required.")
        return value

    def validate_city(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("City is required.")
        return value

    def validate_state(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("State is required.")
        return value

    def validate_description(self, value):
        return normalize_text(value) if value else value

    def validate_contact_email(self, value):
        return value.strip().lower()

    def validate_contact_phone(self, value):
        value = value.strip()
        if not is_valid_phone_number(value):
            raise serializers.ValidationError("Enter a valid contact phone number.")
        return value

    def validate_postal_code(self, value):
        value = value.strip()
        if not value.isdigit() or len(value) != 6:
            raise serializers.ValidationError("Enter a valid 6-digit postal code.")
        return value

    def validate_registration_number(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Hospital registration or licence number is required.")
        if value and Hospital.objects.filter(registration_number__iexact=value).exists():
            raise ConflictError("A hospital with this registration number already exists.")
        return value

    def validate_registration_type(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Enter the issuing registration authority.")
        return value

    def validate_established_year(self, value):
        if value is not None and not 1800 <= value <= date.today().year:
            raise serializers.ValidationError("Enter a valid established year.")
        return value

    def validate_full_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Authorized representative name is required.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise ConflictError("An account with this email already exists.")
        return value

    def validate_phone(self, value):
        value = value.strip()
        if value and not is_valid_phone_number(value):
            raise serializers.ValidationError("Enter a valid phone number.")
        return value

    def validate_registration_document(self, value):
        validate_private_verification_document(value, MAX_HOSPITAL_DOCUMENT_SIZE)
        return value

    def validate_authorized_representative(self, value):
        if not value:
            raise serializers.ValidationError(
                "Confirm that you are authorized to submit this hospital application."
            )
        return value

    def validate(self, attrs):
        request = self.context["request"]
        if request.user.is_authenticated:
            supplied = {"full_name", "email", "phone"}.intersection(attrs)
            if supplied:
                raise serializers.ValidationError(
                    {field: ["Do not submit account credentials while signed in."] for field in sorted(supplied)}
                )
        else:
            missing = {
                field: "This field is required to create the applicant account."
                for field in ("full_name", "email")
                if not attrs.get(field)
            }
            if missing:
                raise serializers.ValidationError(missing)
        name = attrs.get("name", "")
        city = attrs.get("city", "")
        email = attrs.get("contact_email", "")
        duplicate_identity = Hospital.objects.filter(
            name__iexact=name,
            city__iexact=city,
            contact_email__iexact=email,
        ).exists()
        if duplicate_identity:
            raise ConflictError("A matching hospital application already exists.")
        return attrs


class HospitalApplicationResponseSerializer(serializers.Serializer):
    response = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    registration_document = serializers.FileField(required=False, write_only=True)

    def to_internal_value(self, data):
        if hasattr(data, "keys"):
            unknown = set(data.keys()) - set(self.fields.keys())
            if unknown:
                raise serializers.ValidationError(
                    {field: ["Unknown or protected field."] for field in sorted(unknown)}
                )
        return super().to_internal_value(data)

    def validate_registration_document(self, value):
        validate_private_verification_document(value, MAX_HOSPITAL_DOCUMENT_SIZE)
        return value

    def validate(self, attrs):
        hospital = self.context["hospital"]
        if not attrs.get("response", "").strip() and not attrs.get("registration_document"):
            raise serializers.ValidationError(
                {"response": "Provide a response or upload the requested supporting document."}
            )
        if (
            attrs.get("registration_document")
            and hospital.application_documents.count() >= MAX_HOSPITAL_DOCUMENTS
        ):
            raise serializers.ValidationError(
                {"registration_document": "A maximum of 10 supporting documents can be submitted."}
            )
        return attrs


class HospitalApplicationDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = HospitalApplicationDocument
        fields = ("id", "original_filename", "content_type", "created_at")
        read_only_fields = fields


class HospitalApplicationEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = HospitalStatusEvent
        fields = ("previous_status", "new_status", "reason", "created_at")
        read_only_fields = fields


class HospitalProfileSerializer(serializers.ModelSerializer):
    registration_number = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        max_length=100,
        validators=[],
    )

    class Meta:
        model = Hospital
        fields = (
            "id",
            "name",
            "hospital_type",
            "registration_number",
            "registration_type",
            "established_year",
            "description",
            "website",
            "address",
            "city",
            "state",
            "postal_code",
            "contact_email",
            "contact_phone",
            "latitude",
            "longitude",
            "total_beds",
            "emergency_available",
            "available_24_hours",
            "opening_time",
            "closing_time",
            "status",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "status",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "hospital_type": {"required": False, "allow_blank": True},
            "registration_number": {"required": False, "allow_blank": True, "allow_null": True},
            "registration_type": {"required": False, "allow_blank": True},
            "established_year": {"required": False, "allow_null": True},
            "description": {"required": False, "allow_blank": True},
            "website": {"required": False, "allow_blank": True},
            "address": {"required": False, "allow_blank": True},
            "postal_code": {"required": False, "allow_blank": True},
            "latitude": {"required": False, "allow_null": True},
            "longitude": {"required": False, "allow_null": True},
            "total_beds": {"required": False, "allow_null": True},
            "opening_time": {"required": False, "allow_null": True},
            "closing_time": {"required": False, "allow_null": True},
        }

    protected_fields = {
        "status",
        "registration_number",
        "registration_type",
        "reviewed_at",
        "reviewed_by",
        "rejection_reason",
        "suspension_reason",
        "admin_memberships",
        "hospital_admin_memberships",
    }

    def to_internal_value(self, data):
        if not hasattr(data, "keys"):
            return super().to_internal_value(data)
        protected = self.protected_fields.intersection(data.keys())
        if protected:
            raise serializers.ValidationError(
                {field: ["This field cannot be changed through profile management."] for field in sorted(protected)}
            )
        unknown = set(data.keys()) - set(self.fields.keys())
        if unknown:
            raise serializers.ValidationError(
                {field: ["Unknown or protected field."] for field in sorted(unknown)}
            )
        return super().to_internal_value(data)

    def validate_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Hospital name is required.")
        return value

    def validate_description(self, value):
        return normalize_text(value) if value else value

    def validate_contact_email(self, value):
        return value.strip().lower()

    def validate_hospital_type(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Hospital type cannot be blank.")
        return value

    def validate_address(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Hospital address cannot be blank.")
        return value

    def validate_city(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("City cannot be blank.")
        return value

    def validate_state(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("State cannot be blank.")
        return value

    def validate_contact_phone(self, value):
        value = value.strip()
        if not is_valid_phone_number(value):
            raise serializers.ValidationError("Enter a valid contact phone number.")
        return value

    def validate_registration_number(self, value):
        value = normalize_text(value) if value else None
        if value and Hospital.objects.filter(registration_number__iexact=value).exclude(pk=self.instance.pk).exists():
            raise ConflictError("A hospital with this registration number already exists.")
        return value

    def validate_established_year(self, value):
        if value is not None and not 1800 <= value <= date.today().year:
            raise serializers.ValidationError("Enter a valid established year.")
        return value

    def validate_postal_code(self, value):
        value = value.strip()
        if not value or not value.isdigit() or len(value) != 6:
            raise serializers.ValidationError("Enter a valid 6-digit postal code.")
        return value

    def validate(self, attrs):
        if attrs.get("registration_number") == "":
            attrs["registration_number"] = None
        latitude = attrs.get("latitude", self.instance.latitude)
        longitude = attrs.get("longitude", self.instance.longitude)
        if (latitude is None) != (longitude is None):
            raise serializers.ValidationError(
                {"latitude": "Provide both coordinates or leave both blank.", "longitude": "Provide both coordinates or leave both blank."}
            )
        if latitude is not None and not -90 <= latitude <= 90:
            raise serializers.ValidationError({"latitude": "Latitude must be between -90 and 90."})
        if longitude is not None and not -180 <= longitude <= 180:
            raise serializers.ValidationError({"longitude": "Longitude must be between -180 and 180."})

        beds = attrs.get("total_beds", self.instance.total_beds)
        if beds is not None and beds < 1:
            raise serializers.ValidationError({"total_beds": "Total beds must be greater than zero."})

        available_24_hours = attrs.get("available_24_hours", self.instance.available_24_hours)
        hours_touched = {"opening_time", "closing_time", "available_24_hours"}.intersection(attrs)
        if not available_24_hours and hours_touched:
            opening = attrs.get("opening_time", self.instance.opening_time)
            closing = attrs.get("closing_time", self.instance.closing_time)
            if opening is None or closing is None:
                raise serializers.ValidationError(
                    {"opening_time": "Provide both opening and closing times, or set available_24_hours to true."}
                )
        return attrs


class ApplicantHospitalApplicationSerializer(serializers.ModelSerializer):
    status_events = HospitalApplicationEventSerializer(many=True, read_only=True)

    class Meta:
        model = Hospital
        fields = (
            "id",
            "name",
            "status",
            "created_at",
            "updated_at",
            "rejection_reason",
            "status_events",
        )
        read_only_fields = fields


class PlatformHospitalSerializer(serializers.ModelSerializer):
    applicant_email = serializers.SerializerMethodField()
    activation_admin_id = serializers.SerializerMethodField()
    status_events = serializers.SerializerMethodField()
    documents = serializers.SerializerMethodField()

    class Meta:
        model = Hospital
        fields = (
            "id",
            "name",
            "hospital_type",
            "registration_number",
            "registration_type",
            "established_year",
            "description",
            "website",
            "address",
            "city",
            "state",
            "postal_code",
            "contact_email",
            "contact_phone",
            "latitude",
            "longitude",
            "total_beds",
            "emergency_available",
            "available_24_hours",
            "opening_time",
            "closing_time",
            "status",
            "reviewed_at",
            "reviewed_by",
            "rejection_reason",
            "suspension_reason",
            "created_at",
            "updated_at",
            "applicant_email",
            "activation_admin_id",
            "status_events",
            "documents",
        )
        read_only_fields = fields

    def get_applicant_email(self, obj):
        memberships = self._active_memberships(obj)
        return memberships[0].user.email if len(memberships) == 1 else None

    def get_activation_admin_id(self, obj):
        memberships = self._active_memberships(obj)
        eligible = [
            membership.user
            for membership in memberships
            if activation_is_eligible(
                membership.user,
                "hospital",
                obj,
                membership.pk,
            )
        ]
        return eligible[0].pk if len(eligible) == 1 else None

    @staticmethod
    def _active_memberships(obj):
        memberships = getattr(obj, "active_admin_memberships", None)
        if memberships is not None:
            return memberships
        return list(
            HospitalAdminMembership.objects.filter(
                hospital=obj,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).select_related("user")
        )

    def get_status_events(self, obj):
        return [
            {
                "previous_status": event.previous_status or None,
                "new_status": event.new_status,
                "reason": event.reason,
                "actor_id": event.actor_id,
                "created_at": event.created_at,
            }
            for event in obj.status_events.all()
        ]

    def get_documents(self, obj):
        documents = getattr(obj, "prefetched_application_documents", None)
        if documents is None:
            documents = obj.application_documents.all()
        return HospitalApplicationDocumentSerializer(documents, many=True).data


class HospitalDecisionSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate_reason(self, value):
        return value.strip()

    def validate(self, attrs):
        if self.context.get("require_reason") and not attrs.get("reason"):
            raise serializers.ValidationError({"reason": "A reason is required for this decision."})
        return attrs


class PublicHospitalSerializer(serializers.ModelSerializer):
    departments = serializers.SerializerMethodField()
    facilities = serializers.SerializerMethodField()

    def get_departments(self, obj):
        return [
            {"id": department.id, "name": department.name}
            for department in obj.departments.filter(is_active=True).order_by("name", "id")
        ]

    def get_facilities(self, obj):
        return [
            {"id": facility.id, "name": facility.name}
            for facility in obj.facilities.filter(
                is_active=True,
                availability="available",
            ).order_by("name", "id")
        ]

    class Meta:
        model = Hospital
        fields = (
            "id",
            "name",
            "hospital_type",
            "description",
            "website",
            "address",
            "city",
            "state",
            "postal_code",
            "contact_email",
            "contact_phone",
            "latitude",
            "longitude",
            "total_beds",
            "emergency_available",
            "available_24_hours",
            "opening_time",
            "closing_time",
            "departments",
            "facilities",
        )
        read_only_fields = fields
