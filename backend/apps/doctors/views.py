from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import Prefetch, Q
from django.http import FileResponse, Http404
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.accounts.roles import grant_role
from apps.accounts.views import set_refresh_cookie
from apps.hospitals.exceptions import ConflictError
from apps.hospitals.models import Hospital
from common.permissions import IsDoctor, IsHospitalManager, IsPlatformAdmin
from .models import (
    DoctorAffiliationEvent,
    DoctorHospitalAffiliation,
    DoctorProfile,
    DoctorVerificationDocument,
    DoctorVerificationDocumentAccessEvent,
    DoctorVerificationEvent,
)
from .serializers import (
    DoctorAffiliationRequestSerializer,
    DoctorAffiliationSerializer,
    DoctorDecisionSerializer,
    DoctorProfileSerializer,
    DoctorRegistrationSerializer,
    DoctorStatusSerializer,
    DoctorVerificationDocumentSerializer,
    DoctorVerificationDocumentUploadSerializer,
    HospitalAffiliationRequestSerializer,
    HospitalDoctorSerializer,
    PlatformDoctorSerializer,
    PublicDoctorSerializer,
    ProfessionalVerificationSubmissionSerializer,
)


class DoctorRegistrationView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = DoctorRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    email=data["email"],
                    password=data["password"],
                    full_name=data["full_name"],
                    phone=data.get("phone", ""),
                )
                grant_role(user, "doctor", self_registration=True)
                profile = DoctorProfile.objects.create(
                    user=user,
                    display_name=data["display_name"],
                    qualifications=data.get("qualifications", ""),
                    specialization=data.get("specialization", ""),
                    experience_years=data["experience_years"],
                    registration_number=data.get("registration_number", ""),
                    biography=data.get("biography", ""),
                    languages=data.get("languages", []),
                    consultation_fee=data.get("consultation_fee"),
                    currency=data["currency"],
                )
                DoctorVerificationEvent.objects.create(
                    doctor=profile,
                    previous_status="",
                    new_status=DoctorProfile.VerificationStatus.NOT_SUBMITTED,
                    reason="Professional account created; verification not yet submitted.",
                )
        except IntegrityError as exc:
            raise ConflictError("An account or doctor profile with these details already exists.") from exc

        refresh = RefreshToken.for_user(user)
        response = Response(
            {
                "success": True,
                "profile": DoctorProfileSerializer(profile).data,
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


def doctor_profile_for_user(user):
    return get_object_or_404(DoctorProfile, user=user)


class DoctorMeView(APIView):
    permission_classes = [IsDoctor]

    def get(self, request):
        return Response(DoctorProfileSerializer(doctor_profile_for_user(request.user)).data)

    def patch(self, request):
        profile = doctor_profile_for_user(request.user)
        serializer = DoctorProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError as exc:
            raise ConflictError("The doctor profile update conflicts with an existing record.") from exc
        return Response(DoctorProfileSerializer(profile).data)


class DoctorMeStatusView(APIView):
    permission_classes = [IsDoctor]

    def get(self, request):
        profile = doctor_profile_for_user(request.user)
        profile = DoctorProfile.objects.prefetch_related(
            "verification_documents",
            "verification_events",
        ).get(pk=profile.pk)
        return Response(DoctorStatusSerializer(profile).data)


class DoctorVerificationSubmissionView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request):
        serializer = ProfessionalVerificationSubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                doctor = DoctorProfile.objects.select_for_update().get(user=request.user)
                previous_status = doctor.verification_status
                allowed_statuses = (
                    DoctorProfile.VerificationStatus.NOT_SUBMITTED,
                    DoctorProfile.VerificationStatus.NEEDS_INFORMATION,
                    DoctorProfile.VerificationStatus.APPROVED,
                )
                if previous_status not in allowed_statuses:
                    raise ConflictError("This verification application cannot be submitted in its current status.")

                for field, value in serializer.validated_data.items():
                    setattr(doctor, field, value)
                doctor.verification_status = (
                    DoctorProfile.VerificationStatus.PENDING
                    if previous_status == DoctorProfile.VerificationStatus.NOT_SUBMITTED
                    else DoctorProfile.VerificationStatus.RESUBMITTED
                )
                doctor.reviewed_at = None
                doctor.reviewed_by = None
                doctor.rejection_reason = ""
                doctor.save(
                    update_fields=[
                        *serializer.validated_data.keys(),
                        "verification_status",
                        "reviewed_at",
                        "reviewed_by",
                        "rejection_reason",
                        "updated_at",
                    ]
                )
                DoctorVerificationEvent.objects.create(
                    doctor=doctor,
                    previous_status=previous_status,
                    new_status=doctor.verification_status,
                    reason="Professional verification application submitted.",
                    actor=request.user,
                )
        except DoctorProfile.DoesNotExist as exc:
            raise Http404 from exc
        return Response(DoctorStatusSerializer(doctor).data)


class DoctorVerificationDocumentListCreateView(APIView):
    permission_classes = [IsDoctor]

    def get(self, request):
        doctor = doctor_profile_for_user(request.user)
        return Response(
            DoctorVerificationDocumentSerializer(
                doctor.verification_documents.all(),
                many=True,
            ).data
        )

    def post(self, request):
        document = None
        try:
            with transaction.atomic():
                doctor = DoctorProfile.objects.select_for_update().get(user=request.user)
                allowed_statuses = (
                    DoctorProfile.VerificationStatus.NOT_SUBMITTED,
                    DoctorProfile.VerificationStatus.NEEDS_INFORMATION,
                    DoctorProfile.VerificationStatus.APPROVED,
                )
                if doctor.verification_status not in allowed_statuses:
                    raise ConflictError("Documents can only be added before submission or when updates are requested.")
                serializer = DoctorVerificationDocumentUploadSerializer(
                    data=request.data,
                    context={"doctor": doctor},
                )
                serializer.is_valid(raise_exception=True)
                uploaded_file = serializer.validated_data["file"]
                suffix = uploaded_file.name.rsplit(".", 1)[-1].lower()
                content_types = {
                    "pdf": "application/pdf",
                    "png": "image/png",
                    "jpg": "image/jpeg",
                    "jpeg": "image/jpeg",
                }
                document = DoctorVerificationDocument.objects.create(
                    doctor=doctor,
                    document_type=serializer.validated_data["document_type"],
                    file=uploaded_file,
                    original_filename=uploaded_file.name,
                    content_type=content_types[suffix],
                )
        except DoctorProfile.DoesNotExist as exc:
            raise Http404 from exc
        except DatabaseError:
            if document is not None and document.file:
                document.file.delete(save=False)
            raise
        return Response(
            DoctorVerificationDocumentSerializer(document).data,
            status=status.HTTP_201_CREATED,
        )


class PlatformDoctorVerificationDocumentView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request, doctor_id, document_id):
        document = get_object_or_404(
            DoctorVerificationDocument.objects.select_related("doctor"),
            pk=document_id,
            doctor_id=doctor_id,
        )
        document_file = document.file.open("rb")
        DoctorVerificationDocumentAccessEvent.objects.create(
            document=document,
            actor=request.user,
        )
        response = FileResponse(
            document_file,
            content_type=document.content_type,
            as_attachment=True,
            filename=f"professional-verification-{document.pk}.{document.file.name.rsplit('.', 1)[-1]}",
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, no-store"
        return response


class DoctorAffiliationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsDoctor]
    serializer_class = DoctorAffiliationRequestSerializer

    def get_queryset(self):
        return DoctorHospitalAffiliation.objects.filter(
            doctor__user=self.request.user,
        ).select_related("hospital", "department")

    def create(self, request, *args, **kwargs):
        doctor = doctor_profile_for_user(request.user)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hospital = serializer.validated_data["hospital"]
        try:
            with transaction.atomic():
                hospital = Hospital.objects.select_for_update().get(pk=hospital.pk)
                if hospital.status != Hospital.Status.APPROVED:
                    raise serializers.ValidationError(
                        {"hospital": "Affiliation requests can only target approved hospitals."}
                    )
                department = serializer.validated_data.get("department")
                if department and (department.hospital_id != hospital.pk or not department.is_active):
                    raise serializers.ValidationError(
                        {"department": "Select an active department belonging to the target hospital."}
                    )
                affiliation = serializer.save(doctor=doctor, hospital=hospital)
                DoctorAffiliationEvent.objects.create(
                    affiliation=affiliation,
                    previous_status="",
                    new_status=DoctorHospitalAffiliation.Status.PENDING,
                    reason="Affiliation request submitted.",
                    actor=request.user,
                )
        except IntegrityError as exc:
            raise ConflictError("An active or pending affiliation already exists for this hospital.") from exc
        return Response(
            DoctorAffiliationRequestSerializer(affiliation).data,
            status=status.HTTP_201_CREATED,
        )


class DoctorAffiliationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsDoctor]
    serializer_class = DoctorAffiliationSerializer
    lookup_url_kwarg = "affiliation_id"

    def get_queryset(self):
        return DoctorHospitalAffiliation.objects.filter(
            doctor__user=self.request.user,
        ).select_related("hospital", "department")


class CancelDoctorAffiliationView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, affiliation_id):
        try:
            with transaction.atomic():
                affiliation = DoctorHospitalAffiliation.objects.select_for_update().get(
                    pk=affiliation_id,
                    doctor__user=request.user,
                )
                if affiliation.status != DoctorHospitalAffiliation.Status.PENDING:
                    raise ConflictError("Only pending affiliation requests can be cancelled.")
                affiliation.status = DoctorHospitalAffiliation.Status.REVOKED
                affiliation.is_active = False
                affiliation.reviewed_at = timezone.now()
                affiliation.save(update_fields=["status", "is_active", "reviewed_at", "updated_at"])
                DoctorAffiliationEvent.objects.create(
                    affiliation=affiliation,
                    previous_status=DoctorHospitalAffiliation.Status.PENDING,
                    new_status=DoctorHospitalAffiliation.Status.REVOKED,
                    reason="Cancelled by the requesting doctor.",
                    actor=request.user,
                )
        except DoctorHospitalAffiliation.DoesNotExist as exc:
            from django.http import Http404

            raise Http404 from exc
        return Response(DoctorAffiliationSerializer(affiliation).data)


class HospitalDoctorRequestsView(generics.ListAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalAffiliationRequestSerializer

    def get_queryset(self):
        queryset = DoctorHospitalAffiliation.objects.filter(
            hospital_id=self.kwargs["hospital_id"],
        ).select_related("doctor__user", "hospital", "department", "reviewed_by")
        requested_status = self.request.query_params.get("status", "").strip()
        if requested_status:
            valid = {value for value, _ in DoctorHospitalAffiliation.Status.choices}
            if requested_status not in valid:
                raise serializers.ValidationError(
                    {"status": f"Choose one of: {', '.join(sorted(valid))}."}
                )
            queryset = queryset.filter(status=requested_status)
        return queryset


class HospitalDoctorRequestDetailView(generics.RetrieveAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalAffiliationRequestSerializer
    lookup_url_kwarg = "request_id"

    def get_queryset(self):
        return DoctorHospitalAffiliation.objects.filter(
            hospital_id=self.kwargs["hospital_id"],
        ).select_related("doctor__user", "hospital", "department", "reviewed_by")


class HospitalDoctorDecisionView(APIView):
    permission_classes = [IsHospitalManager]
    target_status = None
    require_reason = False

    def post(self, request, hospital_id, request_id):
        decision = DoctorDecisionSerializer(
            data=request.data,
            context={"require_reason": self.require_reason},
        )
        decision.is_valid(raise_exception=True)
        reason = decision.validated_data.get("reason", "")
        try:
            with transaction.atomic():
                affiliation = DoctorHospitalAffiliation.objects.select_for_update().select_related(
                    "doctor__user",
                    "hospital",
                ).get(pk=request_id, hospital_id=hospital_id)
                if affiliation.status != DoctorHospitalAffiliation.Status.PENDING:
                    raise ConflictError("Only pending affiliation requests can be reviewed.")
                if affiliation.doctor.user_id == request.user.pk:
                    from rest_framework.exceptions import PermissionDenied

                    raise PermissionDenied("Doctors cannot review their own affiliation requests.")
                if affiliation.hospital.status != Hospital.Status.APPROVED:
                    raise ConflictError("The hospital must be approved to review affiliation requests.")

                previous_status = affiliation.status
                affiliation.status = self.target_status
                affiliation.reviewed_by = request.user
                affiliation.reviewed_at = timezone.now()
                affiliation.rejection_reason = reason if self.target_status == DoctorHospitalAffiliation.Status.REJECTED else ""
                affiliation.save(
                    update_fields=[
                        "status",
                        "reviewed_by",
                        "reviewed_at",
                        "rejection_reason",
                        "updated_at",
                    ]
                )
                DoctorAffiliationEvent.objects.create(
                    affiliation=affiliation,
                    previous_status=previous_status,
                    new_status=self.target_status,
                    reason=reason,
                    actor=request.user,
                )
        except DoctorHospitalAffiliation.DoesNotExist as exc:
            from django.http import Http404

            raise Http404 from exc
        return Response(HospitalAffiliationRequestSerializer(affiliation).data)


class ApproveHospitalDoctorRequestView(HospitalDoctorDecisionView):
    target_status = DoctorHospitalAffiliation.Status.APPROVED


class RejectHospitalDoctorRequestView(HospitalDoctorDecisionView):
    target_status = DoctorHospitalAffiliation.Status.REJECTED
    require_reason = True


class HospitalDoctorsView(generics.ListAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalDoctorSerializer

    def get_queryset(self):
        hospital_id = self.kwargs["hospital_id"]
        approved_affiliations = DoctorHospitalAffiliation.objects.filter(
            hospital_id=hospital_id,
            status=DoctorHospitalAffiliation.Status.APPROVED,
            is_active=True,
            hospital__status=Hospital.Status.APPROVED,
        ).select_related("hospital", "department")
        return DoctorProfile.objects.filter(
            affiliations__hospital_id=hospital_id,
            affiliations__status=DoctorHospitalAffiliation.Status.APPROVED,
            affiliations__is_active=True,
            affiliations__hospital__status=Hospital.Status.APPROVED,
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
            is_active=True,
            user__is_active=True,
        ).distinct().prefetch_related(
            Prefetch("affiliations", queryset=approved_affiliations, to_attr="hospital_affiliations")
        )


def public_doctor_queryset():
    public_affiliations = DoctorHospitalAffiliation.objects.filter(
        status=DoctorHospitalAffiliation.Status.APPROVED,
        is_active=True,
        hospital__status=Hospital.Status.APPROVED,
    ).select_related("hospital", "department")
    return DoctorProfile.objects.filter(
        verification_status=DoctorProfile.VerificationStatus.APPROVED,
        is_active=True,
        user__is_active=True,
        affiliations__status=DoctorHospitalAffiliation.Status.APPROVED,
        affiliations__is_active=True,
        affiliations__hospital__status=Hospital.Status.APPROVED,
    ).distinct().prefetch_related(
        Prefetch("affiliations", queryset=public_affiliations, to_attr="public_affiliations")
    )


class PublicDoctorListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicDoctorSerializer

    def get_queryset(self):
        queryset = public_doctor_queryset()
        params = self.request.query_params
        name = params.get("name", "").strip()
        specialization = params.get("specialization", "").strip()
        hospital = params.get("hospital", "").strip()
        department = params.get("department", "").strip()
        city = params.get("city", "").strip()
        if name:
            queryset = queryset.filter(display_name__icontains=name)
        if specialization:
            queryset = queryset.filter(specialization__icontains=specialization)
        if hospital:
            if hospital.isdigit():
                queryset = queryset.filter(affiliations__hospital_id=int(hospital))
            else:
                queryset = queryset.filter(affiliations__hospital__name__icontains=hospital)
        if department:
            if department.isdigit():
                queryset = queryset.filter(affiliations__department_id=int(department))
            else:
                queryset = queryset.filter(affiliations__department__name__icontains=department)
        if city:
            queryset = queryset.filter(affiliations__hospital__city__icontains=city)
        minimum_fee = self._decimal_param("min_fee")
        maximum_fee = self._decimal_param("max_fee")
        if minimum_fee is not None and maximum_fee is not None and minimum_fee > maximum_fee:
            raise serializers.ValidationError({"min_fee": "Minimum fee cannot exceed maximum fee."})
        if minimum_fee is not None:
            queryset = queryset.filter(consultation_fee__gte=minimum_fee)
        if maximum_fee is not None:
            queryset = queryset.filter(consultation_fee__lte=maximum_fee)
        minimum_experience = self._integer_param("min_experience")
        maximum_experience = self._integer_param("max_experience")
        if minimum_experience is not None:
            queryset = queryset.filter(experience_years__gte=minimum_experience)
        if maximum_experience is not None:
            queryset = queryset.filter(experience_years__lte=maximum_experience)
        if minimum_experience is not None and maximum_experience is not None and minimum_experience > maximum_experience:
            raise serializers.ValidationError(
                {"min_experience": "Minimum experience cannot exceed maximum experience."}
            )
        ordering = params.get("ordering", "name")
        orderings = {
            "name": "display_name",
            "-name": "-display_name",
            "fee": "consultation_fee",
            "-fee": "-consultation_fee",
            "experience": "experience_years",
            "-experience": "-experience_years",
        }
        if ordering not in orderings:
            raise serializers.ValidationError(
                {"ordering": "Choose name, -name, fee, -fee, experience, or -experience."}
            )
        return queryset.order_by(orderings[ordering], "id")

    def _decimal_param(self, name):
        value = self.request.query_params.get(name)
        if value in (None, ""):
            return None
        try:
            amount = Decimal(value)
        except (InvalidOperation, TypeError, ValueError):
            raise serializers.ValidationError({name: "Enter a valid decimal amount."})
        if not amount.is_finite() or amount < 0:
            raise serializers.ValidationError({name: "Amount must be a non-negative decimal."})
        return amount

    def _integer_param(self, name):
        value = self.request.query_params.get(name)
        if value in (None, ""):
            return None
        try:
            number = int(value)
        except (TypeError, ValueError):
            raise serializers.ValidationError({name: "Enter a non-negative integer."})
        if number < 0:
            raise serializers.ValidationError({name: "Enter a non-negative integer."})
        return number


class PublicDoctorDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicDoctorSerializer
    lookup_url_kwarg = "doctor_id"

    def get_queryset(self):
        return public_doctor_queryset()


class PlatformDoctorRegistrationsView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = PlatformDoctorSerializer

    def get_queryset(self):
        queryset = DoctorProfile.objects.select_related("user", "reviewed_by").prefetch_related(
            "verification_events",
            "verification_documents",
        )
        requested_status = self.request.query_params.get("status", "").strip()
        if requested_status:
            valid = {value for value, _ in DoctorProfile.VerificationStatus.choices}
            if requested_status not in valid:
                raise serializers.ValidationError(
                    {"status": f"Choose one of: {', '.join(sorted(valid))}."}
                )
            queryset = queryset.filter(verification_status=requested_status)
        else:
            queryset = queryset.exclude(
                verification_status=DoctorProfile.VerificationStatus.NOT_SUBMITTED
            )
        return queryset


class PlatformDoctorRegistrationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = PlatformDoctorSerializer
    queryset = DoctorProfile.objects.select_related("user", "reviewed_by").prefetch_related(
        "verification_events",
        "verification_documents",
    )
    lookup_url_kwarg = "doctor_id"


class PlatformDoctorDecisionView(APIView):
    permission_classes = [IsPlatformAdmin]
    target_status = None
    require_reason = False
    allowed_from = (
        DoctorProfile.VerificationStatus.PENDING,
        DoctorProfile.VerificationStatus.RESUBMITTED,
    )

    def post(self, request, doctor_id):
        decision = DoctorDecisionSerializer(
            data=request.data,
            context={"require_reason": self.require_reason},
        )
        decision.is_valid(raise_exception=True)
        reason = decision.validated_data.get("reason", "")
        try:
            with transaction.atomic():
                doctor = DoctorProfile.objects.select_for_update().get(pk=doctor_id)
                if doctor.verification_status not in self.allowed_from:
                    raise ConflictError("Only submitted doctor applications can be reviewed.")
                if self.target_status == DoctorProfile.VerificationStatus.APPROVED:
                    required_fields = {
                        "professional_category": doctor.professional_category,
                        "qualifications": doctor.qualifications,
                        "registration_number": doctor.registration_number,
                        "issuing_council": doctor.issuing_council,
                    }
                    missing_fields = [
                        field for field, value in required_fields.items() if not value.strip()
                    ]
                    if missing_fields:
                        raise serializers.ValidationError(
                            {
                                field: "This professional credential is required before approval."
                                for field in missing_fields
                            }
                        )
                previous_status = doctor.verification_status
                doctor.verification_status = self.target_status
                doctor.reviewed_at = timezone.now()
                doctor.reviewed_by = request.user
                doctor.rejection_reason = reason if self.target_status == DoctorProfile.VerificationStatus.REJECTED else ""
                doctor.save(
                    update_fields=[
                        "verification_status",
                        "reviewed_at",
                        "reviewed_by",
                        "rejection_reason",
                        "updated_at",
                    ]
                )
                DoctorVerificationEvent.objects.create(
                    doctor=doctor,
                    previous_status=previous_status,
                    new_status=self.target_status,
                    reason=reason,
                    actor=request.user,
                )
        except DoctorProfile.DoesNotExist as exc:
            from django.http import Http404

            raise Http404 from exc
        return Response(PlatformDoctorSerializer(doctor).data)


class ApproveDoctorRegistrationView(PlatformDoctorDecisionView):
    target_status = DoctorProfile.VerificationStatus.APPROVED


class RejectDoctorRegistrationView(PlatformDoctorDecisionView):
    target_status = DoctorProfile.VerificationStatus.REJECTED
    require_reason = True


class RequestDoctorInformationView(PlatformDoctorDecisionView):
    target_status = DoctorProfile.VerificationStatus.NEEDS_INFORMATION
    require_reason = True
