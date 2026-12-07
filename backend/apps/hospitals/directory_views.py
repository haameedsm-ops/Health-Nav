import hashlib
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response

from common.permissions import IsHospitalManager
from .exceptions import ConflictError
from .models import Department, DiagnosticTest, Facility, Hospital, HospitalService
from .directory_serializers import (
    DepartmentSerializer,
    DiagnosticComparisonSerializer,
    DiagnosticTestSerializer,
    FacilitySerializer,
    HospitalServiceSerializer,
    PublicDepartmentDiscoverySerializer,
    PublicDepartmentSerializer,
    PublicFacilitySerializer,
    PublicHospitalFilterOptionsSerializer,
    PublicDiagnosticTestSerializer,
    PublicHospitalServiceSerializer,
    ServiceComparisonSerializer,
)
from .public_options import canonical_public_options


def normalize_department_name(value):
    return " ".join(value.split())


class PublicDepartmentDiscoveryView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicDepartmentDiscoverySerializer

    def get_queryset(self):
        rows = Department.objects.filter(
            is_active=True,
            hospital__status=Hospital.Status.APPROVED,
        ).values_list("name", "hospital_id")
        grouped = {}
        for raw_name, hospital_id in rows:
            name = normalize_department_name(raw_name)
            if not name:
                continue
            key = name.casefold()
            entry = grouped.setdefault(key, {"names": {}, "hospitals": set()})
            entry["names"][name] = entry["names"].get(name, 0) + 1
            entry["hospitals"].add(hospital_id)

        departments = []
        for key, entry in grouped.items():
            canonical_name = min(
                entry["names"],
                key=lambda name: (
                    -entry["names"][name],
                    name.casefold(),
                    name.isupper(),
                    name != name.title(),
                    name,
                ),
            )
            departments.append(
                {
                    "name": canonical_name,
                    "slug": slugify(canonical_name) or f"department-{hashlib.sha256(key.encode()).hexdigest()[:8]}",
                    "hospital_count": len(entry["hospitals"]),
                }
            )

        slug_groups = {}
        for department in departments:
            slug_groups.setdefault(department["slug"], []).append(department)
        for slug, matching in slug_groups.items():
            if len(matching) > 1:
                for department in matching:
                    key = department["name"].casefold()
                    suffix = hashlib.sha256(key.encode()).hexdigest()[:8]
                    department["slug"] = f"{slug}-{suffix}"

        return sorted(departments, key=lambda item: (item["name"].casefold(), item["name"]))


class PublicHospitalFilterOptionsView(generics.GenericAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicHospitalFilterOptionsSerializer

    def get(self, request, *args, **kwargs):
        eligible_hospitals = Hospital.objects.filter(status=Hospital.Status.APPROVED)
        options = {
            "types": canonical_public_options(
                eligible_hospitals.values_list("hospital_type", flat=True)
            ),
            "facilities": canonical_public_options(
                Facility.objects.filter(
                    hospital__status=Hospital.Status.APPROVED,
                    is_active=True,
                    availability=Facility.Availability.AVAILABLE,
                ).values_list("name", flat=True)
            ),
        }
        serializer = self.get_serializer(data=options)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data)


class HospitalResourceListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsHospitalManager]
    resource_model = None
    serializer_class = None
    related_fields = ()

    def get_queryset(self):
        queryset = self.resource_model.objects.filter(hospital_id=self.kwargs["hospital_id"])
        return queryset.select_related(*self.related_fields) if self.related_fields else queryset

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["hospital"] = get_object_or_404(Hospital, pk=self.kwargs["hospital_id"])
        return context

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                serializer.save(hospital_id=self.kwargs["hospital_id"])
        except IntegrityError as exc:
            raise ConflictError("A matching record already exists for this hospital.") from exc


class HospitalResourceDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsHospitalManager]
    resource_model = None
    serializer_class = None
    lookup_url_kwarg = "resource_id"
    related_fields = ()

    def get_queryset(self):
        queryset = self.resource_model.objects.filter(hospital_id=self.kwargs["hospital_id"])
        return queryset.select_related(*self.related_fields) if self.related_fields else queryset

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["hospital"] = get_object_or_404(Hospital, pk=self.kwargs["hospital_id"])
        return context

    def perform_update(self, serializer):
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError as exc:
            raise ConflictError("The update conflicts with an existing hospital record.") from exc

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.is_active:
            instance.is_active = False
            instance.save(update_fields=["is_active", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class DepartmentListCreateView(HospitalResourceListCreateView):
    resource_model = Department
    serializer_class = DepartmentSerializer
    related_fields = ("head_of_department",)


class DepartmentDetailView(HospitalResourceDetailView):
    resource_model = Department
    serializer_class = DepartmentSerializer
    lookup_url_kwarg = "department_id"
    related_fields = ("head_of_department",)


class FacilityListCreateView(HospitalResourceListCreateView):
    resource_model = Facility
    serializer_class = FacilitySerializer


class FacilityDetailView(HospitalResourceDetailView):
    resource_model = Facility
    serializer_class = FacilitySerializer
    lookup_url_kwarg = "facility_id"


class HospitalServiceListCreateView(HospitalResourceListCreateView):
    resource_model = HospitalService
    serializer_class = HospitalServiceSerializer
    related_fields = ("department",)


class HospitalServiceDetailView(HospitalResourceDetailView):
    resource_model = HospitalService
    serializer_class = HospitalServiceSerializer
    lookup_url_kwarg = "service_id"
    related_fields = ("department",)


class DiagnosticTestListCreateView(HospitalResourceListCreateView):
    resource_model = DiagnosticTest
    serializer_class = DiagnosticTestSerializer
    related_fields = ("department",)


class DiagnosticTestDetailView(HospitalResourceDetailView):
    resource_model = DiagnosticTest
    serializer_class = DiagnosticTestSerializer
    lookup_url_kwarg = "diagnostic_id"
    related_fields = ("department",)


class PublicHospitalResourceListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    resource_model = None
    serializer_class = None
    lookup_url_kwarg = None
    related_fields = ()

    def get_queryset(self):
        get_object_or_404(
            Hospital,
            pk=self.kwargs["hospital_id"],
            status=Hospital.Status.APPROVED,
        )
        queryset = self.resource_model.objects.filter(
            hospital_id=self.kwargs["hospital_id"],
            hospital__status=Hospital.Status.APPROVED,
            is_active=True,
        )
        return queryset.select_related(*self.related_fields) if self.related_fields else queryset


class PublicHospitalResourceDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    resource_model = None
    serializer_class = None
    lookup_url_kwarg = "resource_id"
    related_fields = ()

    def get_queryset(self):
        get_object_or_404(
            Hospital,
            pk=self.kwargs["hospital_id"],
            status=Hospital.Status.APPROVED,
        )
        queryset = self.resource_model.objects.filter(
            hospital_id=self.kwargs["hospital_id"],
            hospital__status=Hospital.Status.APPROVED,
            is_active=True,
        )
        return queryset.select_related(*self.related_fields) if self.related_fields else queryset


class PublicDepartmentListView(PublicHospitalResourceListView):
    resource_model = Department
    serializer_class = PublicDepartmentSerializer

    def get_queryset(self):
        return super().get_queryset().filter(is_active=True)


class PublicDepartmentDetailView(PublicHospitalResourceDetailView):
    resource_model = Department
    serializer_class = PublicDepartmentSerializer
    lookup_url_kwarg = "department_id"


class PublicFacilityListView(PublicHospitalResourceListView):
    resource_model = Facility
    serializer_class = PublicFacilitySerializer

    def get_queryset(self):
        return super().get_queryset().filter(
            availability=Facility.Availability.AVAILABLE,
        )


class PublicFacilityDetailView(PublicHospitalResourceDetailView):
    resource_model = Facility
    serializer_class = PublicFacilitySerializer
    lookup_url_kwarg = "facility_id"

    def get_queryset(self):
        return super().get_queryset().filter(
            availability=Facility.Availability.AVAILABLE,
        )


class PublicHospitalServiceListView(PublicHospitalResourceListView):
    resource_model = HospitalService
    serializer_class = PublicHospitalServiceSerializer
    related_fields = ("department",)

    def get_queryset(self):
        return super().get_queryset().filter(is_available=True).select_related("hospital", "department")


class PublicHospitalServiceDetailView(PublicHospitalResourceDetailView):
    resource_model = HospitalService
    serializer_class = PublicHospitalServiceSerializer
    lookup_url_kwarg = "service_id"
    related_fields = ("department",)

    def get_queryset(self):
        return super().get_queryset().filter(is_available=True).select_related("hospital", "department")


class PublicDiagnosticTestListView(PublicHospitalResourceListView):
    resource_model = DiagnosticTest
    serializer_class = PublicDiagnosticTestSerializer
    related_fields = ("department",)

    def get_queryset(self):
        return super().get_queryset().filter(is_available=True).select_related("hospital", "department")


class PublicDiagnosticTestDetailView(PublicHospitalResourceDetailView):
    resource_model = DiagnosticTest
    serializer_class = PublicDiagnosticTestSerializer
    lookup_url_kwarg = "diagnostic_id"
    related_fields = ("department",)

    def get_queryset(self):
        return super().get_queryset().filter(is_available=True).select_related("hospital", "department")


class PriceComparisonListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    resource_model = None
    serializer_class = None
    category_choices = ()

    def get_queryset(self):
        queryset = self.resource_model.objects.filter(
            hospital__status=Hospital.Status.APPROVED,
            is_active=True,
            is_available=True,
            price__isnull=False,
        ).select_related("hospital", "department")
        params = self.request.query_params
        name = params.get("name", "").strip()
        category = params.get("category", "").strip().lower()
        city = params.get("city", "").strip()
        hospital_id = params.get("hospital", "").strip()
        if name:
            queryset = queryset.filter(name__icontains=name)
        if category:
            valid_categories = {value for value, _ in self.category_choices}
            if category not in valid_categories:
                raise serializers.ValidationError(
                    {"category": f"Choose one of: {', '.join(sorted(valid_categories))}."}
                )
            queryset = queryset.filter(category=category)
        if city:
            queryset = queryset.filter(hospital__city__icontains=city)
        if hospital_id:
            if not hospital_id.isdigit() or int(hospital_id) < 1:
                raise serializers.ValidationError({"hospital": "Enter a valid hospital ID."})
            queryset = queryset.filter(hospital_id=int(hospital_id))
        minimum = self._price_param("min_price")
        maximum = self._price_param("max_price")
        if minimum is not None and maximum is not None and minimum > maximum:
            raise serializers.ValidationError({"min_price": "Minimum price cannot exceed maximum price."})
        if minimum is not None:
            queryset = queryset.filter(price__gte=minimum)
        if maximum is not None:
            queryset = queryset.filter(price__lte=maximum)
        ordering = params.get("ordering", "price")
        ordering_aliases = {
            "price_asc": "price",
            "price_desc": "-price",
            "price": "price",
            "-price": "-price",
        }
        if ordering not in ordering_aliases:
            raise serializers.ValidationError(
                {"ordering": "Choose price_asc or price_desc."}
            )
        return queryset.order_by(ordering_aliases[ordering], "hospital_id", "id")

    def _price_param(self, name):
        value = self.request.query_params.get(name)
        if value in (None, ""):
            return None
        try:
            price = Decimal(value)
        except (InvalidOperation, TypeError, ValueError):
            raise serializers.ValidationError({name: "Enter a valid decimal amount."})
        if not price.is_finite() or price < 0:
            raise serializers.ValidationError({name: "Price must be a non-negative decimal amount."})
        return price


class ServicePriceComparisonView(PriceComparisonListView):
    resource_model = HospitalService
    serializer_class = ServiceComparisonSerializer
    category_choices = HospitalService.Category.choices


class DiagnosticPriceComparisonView(PriceComparisonListView):
    resource_model = DiagnosticTest
    serializer_class = DiagnosticComparisonSerializer
    category_choices = DiagnosticTest.Category.choices
