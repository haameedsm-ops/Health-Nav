from django.db import IntegrityError, transaction
from django.db.models import Case, IntegerField, Prefetch, Q, Value, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import CanManageHospitalProfile, IsPlatformAdmin
from .exceptions import ConflictError
from .models import Hospital, HospitalAdminMembership, HospitalStatusEvent
from .serializers import (
    ApplicantHospitalApplicationSerializer,
    HospitalDecisionSerializer,
    HospitalProfileSerializer,
    HospitalRegistrationSerializer,
    PlatformHospitalSerializer,
    PublicHospitalSerializer,
)


class HospitalRegistrationView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = HospitalRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                hospital = serializer.save(status=Hospital.Status.PENDING)
                HospitalAdminMembership.objects.create(
                    user=request.user,
                    hospital=hospital,
                    status=HospitalAdminMembership.Status.ACTIVE,
                )
                HospitalStatusEvent.objects.create(
                    hospital=hospital,
                    previous_status="",
                    new_status=Hospital.Status.PENDING,
                    reason="Application submitted.",
                    actor=request.user,
                )
        except IntegrityError as exc:
            raise ConflictError(
                "A hospital application with the supplied registration details already exists."
            ) from exc

        return Response(
            {
                "success": True,
                "message": "Hospital application submitted for review.",
                "hospital_id": hospital.pk,
                "application": ApplicantHospitalApplicationSerializer(hospital).data,
            },
            status=status.HTTP_201_CREATED,
        )


class MyHospitalApplicationsView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ApplicantHospitalApplicationSerializer

    def get_queryset(self):
        return Hospital.objects.filter(
            admin_memberships__user=self.request.user,
            admin_memberships__status=HospitalAdminMembership.Status.ACTIVE,
        ).distinct().order_by("-created_at", "-id")


class HospitalProfileView(APIView):
    permission_classes = [CanManageHospitalProfile]

    def get_hospital(self, hospital_id):
        return get_object_or_404(Hospital, pk=hospital_id)

    def get(self, request, hospital_id):
        hospital = self.get_hospital(hospital_id)
        self.check_object_permissions(request, hospital)
        return Response(HospitalProfileSerializer(hospital).data)

    def patch(self, request, hospital_id):
        hospital = self.get_hospital(hospital_id)
        self.check_object_permissions(request, hospital)
        serializer = HospitalProfileSerializer(
            hospital,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
        except IntegrityError as exc:
            raise ConflictError("The supplied hospital profile conflicts with an existing record.") from exc
        return Response(HospitalProfileSerializer(hospital).data)


class PublicHospitalListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicHospitalSerializer

    def get_queryset(self):
        queryset = Hospital.objects.filter(status=Hospital.Status.APPROVED)
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(city__icontains=search)
                | Q(state__icontains=search)
                | Q(postal_code__icontains=search)
            )
        q = self.request.query_params.get("q", "").strip()
        if q:
            queryset = queryset.filter(
                Q(name__icontains=q)
                | Q(city__icontains=q)
                | Q(state__icontains=q)
                | Q(postal_code__icontains=q)
            )
        city = self.request.query_params.get("city", "").strip()
        if city:
            queryset = queryset.filter(city__iexact=city)
        hospital_type = self.request.query_params.get("type", "").strip()
        if hospital_type:
            queryset = queryset.filter(hospital_type__iexact=hospital_type)
        departments = self.request.query_params.getlist("department")
        if departments:
            department_query = Q()
            for department in departments:
                name = department.strip().replace("-", " ")
                if name:
                    department_query |= Q(
                        departments__name__icontains=name,
                        departments__is_active=True,
                    )
            queryset = queryset.filter(department_query)
        facilities = self.request.query_params.getlist("facility")
        for facility in facilities:
            name = facility.strip().replace("-", " ")
            if name:
                queryset = queryset.filter(
                    facilities__name__icontains=name,
                    facilities__is_active=True,
                    facilities__availability="available",
                )
        return queryset.distinct().order_by("name", "id")


class PublicHospitalDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicHospitalSerializer
    queryset = Hospital.objects.filter(status=Hospital.Status.APPROVED)
    lookup_url_kwarg = "hospital_id"


class PlatformApplicationsView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = PlatformHospitalSerializer

    def get_queryset(self):
        queryset = Hospital.objects.all().prefetch_related(
            "status_events",
            Prefetch(
                "admin_memberships",
                queryset=HospitalAdminMembership.objects.filter(
                    status=HospitalAdminMembership.Status.ACTIVE,
                ).select_related("user"),
                to_attr="active_admin_memberships",
            ),
        )
        requested_status = self.request.query_params.get("status", "").strip()
        if requested_status:
            valid_statuses = {value for value, _ in Hospital.Status.choices}
            if requested_status not in valid_statuses:
                raise serializers.ValidationError(
                    {"status": f"Choose one of: {', '.join(sorted(valid_statuses))}."}
                )
            queryset = queryset.filter(status=requested_status)
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(registration_number__icontains=search)
                | Q(contact_email__icontains=search)
                | Q(city__icontains=search)
                | Q(state__icontains=search)
            )
        ordering = self.request.query_params.get("ordering", "").strip()
        if ordering:
            orderings = {
                "created_at": ("created_at", "id"),
                "-created_at": ("-created_at", "-id"),
            }
            if ordering not in orderings:
                raise serializers.ValidationError(
                    {"ordering": "Choose created_at or -created_at."}
                )
            return queryset.order_by(*orderings[ordering])
        return queryset.annotate(
            pending_priority=Case(
                When(status=Hospital.Status.PENDING, then=Value(0)),
                default=Value(1),
                output_field=IntegerField(),
            )
        ).order_by("pending_priority", "created_at", "id")


class PlatformHospitalDetailView(generics.RetrieveAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = PlatformHospitalSerializer
    queryset = Hospital.objects.all().prefetch_related(
        "status_events",
        Prefetch(
            "admin_memberships",
            queryset=HospitalAdminMembership.objects.filter(
                status=HospitalAdminMembership.Status.ACTIVE,
            ).select_related("user"),
            to_attr="active_admin_memberships",
        ),
    )
    lookup_url_kwarg = "hospital_id"


class HospitalStatusTransitionView(APIView):
    permission_classes = [IsPlatformAdmin]
    target_status = None
    allowed_from = ()
    require_reason = False

    def post(self, request, hospital_id):
        serializer = HospitalDecisionSerializer(
            data=request.data,
            context={"require_reason": self.require_reason},
        )
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data.get("reason", "")

        try:
            with transaction.atomic():
                hospital = Hospital.objects.select_for_update().get(pk=hospital_id)
                if HospitalAdminMembership.objects.filter(
                    user=request.user,
                    hospital=hospital,
                    status=HospitalAdminMembership.Status.ACTIVE,
                ).exists():
                    raise PermissionDenied("Hospital administrators cannot review their own hospital.")
                if hospital.status not in self.allowed_from:
                    raise ConflictError(
                        f"Cannot change hospital status from '{hospital.status}' to '{self.target_status}'."
                    )

                previous_status = hospital.status
                hospital.status = self.target_status
                update_fields = ["status", "updated_at"]
                now = timezone.now()
                if self.target_status in (Hospital.Status.APPROVED, Hospital.Status.REJECTED):
                    hospital.reviewed_at = now
                    hospital.reviewed_by = request.user
                    update_fields.extend(["reviewed_at", "reviewed_by"])
                if self.target_status == Hospital.Status.APPROVED:
                    hospital.rejection_reason = ""
                    hospital.suspension_reason = ""
                    update_fields.extend(["rejection_reason", "suspension_reason"])
                elif self.target_status == Hospital.Status.REJECTED:
                    hospital.rejection_reason = reason
                    update_fields.append("rejection_reason")
                elif self.target_status == Hospital.Status.SUSPENDED:
                    hospital.suspension_reason = reason
                    update_fields.append("suspension_reason")

                hospital.save(update_fields=update_fields)
                HospitalStatusEvent.objects.create(
                    hospital=hospital,
                    previous_status=previous_status,
                    new_status=self.target_status,
                    reason=reason,
                    actor=request.user,
                )
        except Hospital.DoesNotExist as exc:
            from django.http import Http404

            raise Http404 from exc

        return Response(
            {
                "success": True,
                "hospital": PlatformHospitalSerializer(hospital).data,
            }
        )


class ApproveHospitalView(HospitalStatusTransitionView):
    target_status = Hospital.Status.APPROVED
    allowed_from = (Hospital.Status.PENDING,)


class RejectHospitalView(HospitalStatusTransitionView):
    target_status = Hospital.Status.REJECTED
    allowed_from = (Hospital.Status.PENDING,)
    require_reason = True


class SuspendHospitalView(HospitalStatusTransitionView):
    target_status = Hospital.Status.SUSPENDED
    allowed_from = (Hospital.Status.APPROVED,)
    require_reason = True


class ReinstateHospitalView(HospitalStatusTransitionView):
    target_status = Hospital.Status.APPROVED
    allowed_from = (Hospital.Status.SUSPENDED,)
