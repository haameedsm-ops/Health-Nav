import re

from rest_framework import serializers

from .models import Department, DiagnosticTest, Facility, HospitalService


CURRENCY_PATTERN = re.compile(r"^[A-Z]{3}$")


def normalize_text(value):
    return " ".join(value.strip().split())


class StrictInputMixin:
    def to_internal_value(self, data):
        if hasattr(data, "keys"):
            unknown = set(data.keys()) - set(self.fields.keys())
            if unknown:
                raise serializers.ValidationError(
                    {field: ["Unknown or protected field."] for field in sorted(unknown)}
                )
        return super().to_internal_value(data)


class DepartmentSerializer(StrictInputMixin, serializers.ModelSerializer):
    head_of_department_name = serializers.CharField(
        source="head_of_department.full_name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Department
        fields = (
            "id",
            "name",
            "description",
            "head_of_department",
            "head_of_department_name",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"description": {"required": False, "allow_blank": True}}

    def validate_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Department name is required.")
        return value

    def validate_description(self, value):
        return normalize_text(value) if value else value

    def validate_head_of_department(self, user):
        if user is None:
            return None
        hospital_id = self.context["hospital"].pk
        from apps.doctors.models import DoctorHospitalAffiliation, DoctorProfile

        valid_doctor = DoctorProfile.objects.filter(
            user=user,
            user__is_active=True,
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
            is_active=True,
            affiliations__hospital_id=hospital_id,
            affiliations__status=DoctorHospitalAffiliation.Status.APPROVED,
            affiliations__is_active=True,
        ).exists()
        if not valid_doctor:
            raise serializers.ValidationError(
                "The head of department must be an active, verified doctor affiliated with this hospital."
            )
        return user

    def validate(self, attrs):
        hospital = self.context["hospital"]
        name = attrs.get("name", getattr(self.instance, "name", ""))
        if Department.objects.filter(
            hospital=hospital,
            normalized_name__iexact=name,
        ).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError({"name": "This department already exists at this hospital."})
        return attrs


class PublicDepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ("id", "name", "description")
        read_only_fields = fields


class PublicDepartmentDiscoverySerializer(serializers.Serializer):
    name = serializers.CharField()
    slug = serializers.SlugField()
    hospital_count = serializers.IntegerField(min_value=1)


class PublicHospitalFilterOptionsSerializer(serializers.Serializer):
    types = serializers.ListField(child=serializers.CharField())
    facilities = serializers.ListField(child=serializers.CharField())


class FacilitySerializer(StrictInputMixin, serializers.ModelSerializer):
    class Meta:
        model = Facility
        fields = (
            "id",
            "name",
            "category",
            "description",
            "availability",
            "opening_time",
            "closing_time",
            "charges",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"description": {"required": False, "allow_blank": True}}

    def validate_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Facility name is required.")
        return value

    def validate_description(self, value):
        return normalize_text(value) if value else value

    def validate(self, attrs):
        opening = attrs.get("opening_time", getattr(self.instance, "opening_time", None))
        closing = attrs.get("closing_time", getattr(self.instance, "closing_time", None))
        if (opening is None) != (closing is None):
            raise serializers.ValidationError(
                {"opening_time": "Provide both operating hours or leave both blank."}
            )
        charges = attrs.get("charges", getattr(self.instance, "charges", None))
        if charges is not None and charges < 0:
            raise serializers.ValidationError({"charges": "Charges cannot be negative."})
        return attrs


class PublicFacilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Facility
        fields = (
            "id",
            "name",
            "category",
            "description",
            "availability",
            "opening_time",
            "closing_time",
            "charges",
        )
        read_only_fields = fields


class DepartmentBoundSerializer(StrictInputMixin, serializers.ModelSerializer):
    def validate_department(self, department):
        if department is None:
            return None
        hospital = self.context["hospital"]
        if department.hospital_id != hospital.pk or not department.is_active:
            raise serializers.ValidationError(
                "Select an active department belonging to this hospital."
            )
        return department

    def validate_name(self, value):
        value = normalize_text(value)
        if not value:
            raise serializers.ValidationError("Name is required.")
        return value

    def validate_description(self, value):
        return normalize_text(value) if value else value

    def validate_currency(self, value):
        value = value.strip().upper()
        if not CURRENCY_PATTERN.fullmatch(value):
            raise serializers.ValidationError("Currency must be a three-letter ISO code.")
        return value


class HospitalServiceSerializer(DepartmentBoundSerializer):
    class Meta:
        model = HospitalService
        fields = (
            "id",
            "department",
            "name",
            "description",
            "category",
            "price",
            "currency",
            "is_available",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {
            "description": {"required": False, "allow_blank": True},
            "currency": {"required": False},
            "is_available": {"required": False},
            "is_active": {"required": False},
            "price": {"required": False, "allow_null": True, "min_value": 0},
            "department": {"required": False, "allow_null": True},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)
        hospital = self.context["hospital"]
        name = attrs.get("name", getattr(self.instance, "name", ""))
        if HospitalService.objects.filter(
            hospital=hospital,
            normalized_name__iexact=name,
        ).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError({"name": "This service already exists at this hospital."})
        return attrs


class DiagnosticTestSerializer(DepartmentBoundSerializer):
    class Meta:
        model = DiagnosticTest
        fields = (
            "id",
            "department",
            "name",
            "code",
            "category",
            "description",
            "price",
            "currency",
            "turnaround_time_minutes",
            "is_available",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {
            "code": {"required": False, "allow_null": True, "allow_blank": True},
            "description": {"required": False, "allow_blank": True},
            "currency": {"required": False},
            "turnaround_time_minutes": {"required": False, "allow_null": True, "min_value": 1},
            "is_available": {"required": False},
            "is_active": {"required": False},
            "department": {"required": False, "allow_null": True},
            "price": {"min_value": 0},
        }

    def validate_code(self, value):
        value = normalize_text(value).upper() if value else None
        return value or None

    def validate(self, attrs):
        attrs = super().validate(attrs)
        hospital = self.context["hospital"]
        code = attrs.get("code", getattr(self.instance, "code", None))
        if code and DiagnosticTest.objects.filter(
            hospital=hospital,
            code__iexact=code,
        ).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError({"code": "This test code is already used at this hospital."})
        turnaround = attrs.get(
            "turnaround_time_minutes",
            getattr(self.instance, "turnaround_time_minutes", None),
        )
        if turnaround is not None and turnaround < 1:
            raise serializers.ValidationError(
                {"turnaround_time_minutes": "Turnaround time must be a positive number of minutes."}
            )
        return attrs


class PublicHospitalServiceSerializer(serializers.ModelSerializer):
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = HospitalService
        fields = (
            "id",
            "hospital_id",
            "hospital_name",
            "city",
            "department_name",
            "name",
            "description",
            "category",
            "price",
            "currency",
        )


class PublicDiagnosticTestSerializer(serializers.ModelSerializer):
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = DiagnosticTest
        fields = (
            "id",
            "hospital_id",
            "hospital_name",
            "city",
            "department_name",
            "name",
            "description",
            "category",
            "price",
            "currency",
            "turnaround_time_minutes",
        )


class ServiceComparisonSerializer(serializers.ModelSerializer):
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = HospitalService
        fields = (
            "id",
            "hospital_id",
            "hospital_name",
            "city",
            "department_name",
            "name",
            "description",
            "category",
            "price",
            "currency",
        )


class DiagnosticComparisonSerializer(serializers.ModelSerializer):
    hospital_id = serializers.IntegerField(read_only=True)
    hospital_name = serializers.CharField(source="hospital.name", read_only=True)
    city = serializers.CharField(source="hospital.city", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default=None)

    class Meta:
        model = DiagnosticTest
        fields = (
            "id",
            "hospital_id",
            "hospital_name",
            "city",
            "department_name",
            "name",
            "category",
            "description",
            "price",
            "currency",
            "turnaround_time_minutes",
        )
