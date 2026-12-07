from decimal import Decimal, InvalidOperation
import hashlib
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import Exists, F, OuterRef, Prefetch, Q
from django.http import FileResponse, Http404
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.exceptions import Throttled
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.activation import (
    activation_is_eligible,
    activation_resend_wait_seconds,
    issue_account_activation,
    send_account_activation_email,
)
from apps.accounts.models import AccountActivationToken
from apps.accounts.roles import grant_role
from apps.hospitals.exceptions import ConflictError
from apps.hospitals.models import Department, Hospital
from common.permissions import IsDoctor, IsDoctorForVerification, IsHospitalManager, IsPlatformAdmin
from common.private_documents import validate_private_verification_document
from .models import (
    DoctorAffiliationEvent,
    DoctorHospitalAffiliation,
    DoctorHospitalInvitation,
    DoctorListingClaim,
    DoctorListingClaimEvent,
    HospitalDoctorListingAudit,
    DoctorProfile,
    DoctorVerificationDocument,
    DoctorVerificationDocumentAccessEvent,
    DoctorVerificationEvent,
    HospitalDoctorListing,
)
from .serializers import (
    DoctorAffiliationRequestSerializer,
    DoctorAffiliationSerializer,
    DoctorHospitalInvitationCreateSerializer,
    DoctorHospitalInvitationSerializer,
    HospitalDoctorDirectorySerializer,
    AffiliationEndingRequestSerializer,
    AffiliationEndingResponseSerializer,
    AffiliationEndingResolutionSerializer,
    DoctorDecisionSerializer,
    DoctorListingClaimDisputeResolutionSerializer,
    DoctorListingClaimCreateSerializer,
    DoctorListingClaimResubmitSerializer,
    DoctorListingClaimSerializer,
    DoctorProfileSerializer,
    DoctorRegistrationSerializer,
    DoctorStatusSerializer,
    DoctorVerificationDocumentSerializer,
    DoctorVerificationDocumentUploadSerializer,
    HospitalAdminAffiliationRequestSerializer,
    HospitalAffiliationRequestSerializer,
    HospitalDoctorListingClaimSerializer,
    HospitalDoctorListingSerializer,
    HospitalDoctorSerializer,
    PlatformDoctorListingClaimSerializer,
    PublicHospitalDoctorListingSerializer,
    PlatformDoctorSerializer,
    PublicDoctorSerializer,
    ProfessionalVerificationSubmissionSerializer,
)


MAX_REGISTRATION_DOCUMENTS = 10
MAX_REGISTRATION_DOCUMENT_SIZE = 10 * 1024 * 1024
logger = logging.getLogger(__name__)


def expire_pending_invitations(queryset):
    now = timezone.now()
    queryset.filter(
        status=DoctorHospitalInvitation.Status.PENDING,
        expires_at__lte=now,
    ).update(status=DoctorHospitalInvitation.Status.EXPIRED)
    return queryset


def send_invitation_email(invitation, event):
    subject = f"HealthNav hospital invitation: {invitation.hospital.name}"
    message = (
        f"{invitation.hospital.name} has {event}.\n"
        f"Doctor: {invitation.doctor.display_name}\n"
        f"Hospital: {invitation.hospital.name}\n"
        f"Sign in at {settings.PASSWORD_RESET_FRONTEND_URL}/login and open the Doctor Portal's Hospital Affiliations page to review this update."
    )
    recipients = [invitation.doctor.user.email]
    if event in ("cancelled", "accepted", "rejected"):
        recipients = [invitation.invited_by.email] if invitation.invited_by else recipients
    if not recipients:
        logger.warning(
            "Doctor invitation email has no recipient (event=%s, invitation_id=%s).",
            event,
            invitation.pk,
        )
        return False
    try:
        delivered = send_mail(subject, message, settings.DEFAULT_FROM_EMAIL, recipients, fail_silently=False)
    except Exception as exc:
        logger.error(
            "Doctor invitation email delivery failed (event=%s, invitation_id=%s, error=%s).",
            event,
            invitation.pk,
            type(exc).__name__,
        )
        return False
    return delivered == len(recipients)


class DoctorRegistrationView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = DoctorRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        document_types = {
            "registration_document": DoctorVerificationDocument.DocumentType.REGISTRATION,
            "qualification_document": DoctorVerificationDocument.DocumentType.QUALIFICATION,
        }
        documents = []
        for field_name, document_type in document_types.items():
            uploaded = request.FILES.get(field_name)
            if uploaded:
                _, content_type = validate_private_verification_document(uploaded, MAX_REGISTRATION_DOCUMENT_SIZE)
                documents.append((document_type, uploaded, content_type))
        for uploaded in request.FILES.getlist("other_documents"):
            _, content_type = validate_private_verification_document(uploaded, MAX_REGISTRATION_DOCUMENT_SIZE)
            documents.append((DoctorVerificationDocument.DocumentType.OTHER, uploaded, content_type))

        if len(documents) > MAX_REGISTRATION_DOCUMENTS:
            raise serializers.ValidationError({"documents": "A maximum of 10 supporting documents can be submitted."})

        professional_payload = bool(documents) or any(data.get(key) not in (None, "") for key in (
            "professional_category",
            "qualifications",
            "registration_number",
            "issuing_council",
        ))
        if professional_payload:
            for key, label in (
                ("professional_category", "Professional category"),
                ("qualifications", "Qualifications"),
                ("registration_number", "Professional registration number"),
                ("issuing_council", "Issuing council or authority"),
            ):
                if not data.get(key):
                    raise serializers.ValidationError({key: f"{label} is required when submitting professional credentials."})
        if professional_payload:
            if not any(document_type == DoctorVerificationDocument.DocumentType.REGISTRATION for document_type, _, _ in documents):
                raise serializers.ValidationError({"registration_document": "A professional registration certificate is required when submitting credentials."})
            if not any(document_type == DoctorVerificationDocument.DocumentType.QUALIFICATION for document_type, _, _ in documents):
                raise serializers.ValidationError({"qualification_document": "A qualification certificate is required when submitting credentials."})

        saved_documents = []
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    email=data["email"],
                    password=None,
                    full_name=data["full_name"],
                    phone=data.get("phone", ""),
                    is_active=False,
                    activation_required=True,
                )
                grant_role(user, "doctor", self_registration=True)
                profile = DoctorProfile.objects.create(
                    user=user,
                    display_name=data["display_name"],
                    qualifications=data.get("qualifications", ""),
                    specialization=data.get("specialization", ""),
                    experience_years=data["experience_years"],
                    registration_number=data.get("registration_number", ""),
                    professional_category=data.get("professional_category", ""),
                    issuing_council=data.get("issuing_council", ""),
                    registration_date=data.get("registration_date"),
                    biography=data.get("biography", ""),
                    languages=data.get("languages", []),
                    practice_city=data.get("practice_city", ""),
                    practice_state=data.get("practice_state", ""),
                    consultation_fee=data.get("consultation_fee"),
                    currency=data["currency"],
                    verification_status=(
                        DoctorProfile.VerificationStatus.PENDING
                        if professional_payload
                        else DoctorProfile.VerificationStatus.NOT_SUBMITTED
                    ),
                )
                initial_status = profile.verification_status
                DoctorVerificationEvent.objects.create(
                    doctor=profile,
                    previous_status="",
                    new_status=initial_status,
                    reason=(
                        "Professional credentials submitted with the account registration."
                        if professional_payload
                        else "Professional account created; verification not yet submitted."
                    ),
                )
                for document_type, uploaded, content_type in documents:
                    document = DoctorVerificationDocument(
                        doctor=profile,
                        document_type=document_type,
                        original_filename=uploaded.name,
                        content_type=content_type,
                    )
                    document.file.save(uploaded.name, uploaded, save=False)
                    saved_documents.append(document)
                    document.save()
        except IntegrityError as exc:
            for document in saved_documents:
                if document.file:
                    document.file.delete(save=False)
            raise ConflictError("An account or professional registration number with these details already exists.") from exc
        except DatabaseError:
            for document in saved_documents:
                if document.file:
                    document.file.delete(save=False)
            raise
        except Exception:
            for document in saved_documents:
                if document.file:
                    document.file.delete(save=False)
            raise

        response = Response(
            {
                "success": True,
                "message": "Your professional application was submitted. You will receive a secure activation link after approval.",
                "profile": DoctorProfileSerializer(profile).data,
            },
            status=status.HTTP_201_CREATED,
        )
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
    permission_classes = [IsDoctorForVerification]

    def post(self, request):
        doctor = get_object_or_404(DoctorProfile, user=request.user)
        serializer = ProfessionalVerificationSubmissionSerializer(
            data=request.data,
            context={"doctor": doctor},
        )
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                doctor = DoctorProfile.objects.select_for_update().get(user=request.user)
                previous_status = doctor.verification_status
                allowed_statuses = (
                    DoctorProfile.VerificationStatus.NOT_SUBMITTED,
                    DoctorProfile.VerificationStatus.NEEDS_INFORMATION,
                    DoctorProfile.VerificationStatus.REJECTED,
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
                doctor.public_profile_visible = False
                doctor.reviewed_at = None
                doctor.reviewed_by = None
                doctor.rejection_reason = ""
                doctor.save(
                    update_fields=[
                        *serializer.validated_data.keys(),
                        "verification_status",
                        "public_profile_visible",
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
    permission_classes = [IsDoctorForVerification]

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
                    DoctorProfile.VerificationStatus.REJECTED,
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


class HospitalDoctorDirectorySearchView(generics.ListAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalDoctorDirectorySerializer

    def get_queryset(self):
        hospital_id = self.kwargs["hospital_id"]
        invitation_queryset = DoctorHospitalInvitation.objects.filter(hospital_id=hospital_id)
        expire_pending_invitations(invitation_queryset)
        search = self.request.query_params.get("search", "").strip()
        normalized_search = "".join(c for c in search.upper() if c.isalnum())
        queryset = DoctorProfile.objects.filter(
            is_active=True,
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
            public_profile_visible=True,
            user__is_active=True,
            user__activation_required=False,
        ).select_related("user")
        if search:
            search_query = (
                Q(display_name__icontains=search)
                | Q(specialization__icontains=search)
                | Q(qualifications__icontains=search)
                | Q(registration_number__icontains=search)
            )
            if normalized_search:
                search_query |= Q(normalized_registration_number__icontains=normalized_search)
            queryset = queryset.filter(search_query)
        return queryset.exclude(
            affiliations__hospital_id=hospital_id,
            affiliations__status__in=(
                DoctorHospitalAffiliation.Status.PENDING,
                DoctorHospitalAffiliation.Status.APPROVED,
                DoctorHospitalAffiliation.Status.ENDING_REQUESTED,
                DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
            ),
            affiliations__is_active=True,
        ).exclude(
            hospital_invitations__hospital_id=hospital_id,
            hospital_invitations__status=DoctorHospitalInvitation.Status.PENDING,
        ).distinct()


class HospitalDoctorInvitationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = DoctorHospitalInvitationSerializer

    def get_queryset(self):
        queryset = DoctorHospitalInvitation.objects.filter(hospital_id=self.kwargs["hospital_id"]).select_related(
            "hospital", "doctor__user", "department", "invited_by"
        )
        expire_pending_invitations(queryset)
        status_filter = self.request.query_params.get("status", "").strip()
        if status_filter:
            if status_filter not in {choice for choice, _ in DoctorHospitalInvitation.Status.choices}:
                raise serializers.ValidationError({"status": "Invalid invitation status."})
            queryset = queryset.filter(status=status_filter)
        return queryset

    def create(self, request, *args, **kwargs):
        hospital_id = kwargs["hospital_id"]
        serializer = DoctorHospitalInvitationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            hospital = Hospital.objects.select_for_update().get(pk=hospital_id, status=Hospital.Status.APPROVED)
            doctor = get_object_or_404(
                DoctorProfile.objects.select_for_update().select_related("user"),
                pk=serializer.validated_data["doctor"],
            )
            if (
                not doctor.is_active
                or doctor.verification_status != DoctorProfile.VerificationStatus.APPROVED
                or not doctor.public_profile_visible
                or not doctor.user.is_active
                or doctor.user.activation_required
            ):
                raise serializers.ValidationError({"doctor": "Only verified, active and activated doctors can be invited."})
            department_id = serializer.validated_data.get("department")
            department = None
            if department_id:
                department = Department.objects.filter(pk=department_id, hospital=hospital, is_active=True).first()
                if not department:
                    raise serializers.ValidationError({"department": "Select an active department belonging to this hospital."})
            DoctorHospitalInvitation.objects.filter(
                hospital=hospital,
                doctor=doctor,
                status=DoctorHospitalInvitation.Status.PENDING,
                expires_at__lte=timezone.now(),
            ).update(status=DoctorHospitalInvitation.Status.EXPIRED)
            if DoctorHospitalAffiliation.objects.filter(
                doctor=doctor,
                hospital=hospital,
                status__in=("pending", "approved", "ending_requested", "ending_disputed"),
                is_active=True,
            ).exists():
                raise ConflictError("An active affiliation or affiliation request already exists for this doctor.")
            raw_token = secrets.token_urlsafe(48)
            token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
            lifetime = int(getattr(settings, "DOCTOR_INVITATION_LIFETIME_MINUTES", 10080))
            try:
                invitation = DoctorHospitalInvitation.objects.create(
                    hospital=hospital,
                    doctor=doctor,
                    department=department,
                    designation=serializer.validated_data["designation"],
                    message=serializer.validated_data["message"],
                    token_hash=token_hash,
                    invited_by=request.user,
                    expires_at=timezone.now() + timedelta(minutes=lifetime),
                )
            except IntegrityError as exc:
                raise ConflictError("A pending invitation already exists for this doctor and hospital.") from exc
        email_sent = send_invitation_email(invitation, "sent")
        response_data = DoctorHospitalInvitationSerializer(invitation).data
        response_data["email_notification_sent"] = email_sent
        return Response(response_data, status=status.HTTP_201_CREATED)


class HospitalDoctorInvitationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = DoctorHospitalInvitationSerializer
    lookup_url_kwarg = "invitation_id"

    def get_queryset(self):
        queryset = DoctorHospitalInvitation.objects.filter(hospital_id=self.kwargs["hospital_id"]).select_related(
            "hospital", "doctor__user", "department"
        )
        expire_pending_invitations(queryset)
        return queryset


class HospitalCancelDoctorInvitationView(APIView):
    permission_classes = [IsHospitalManager]

    def post(self, request, hospital_id, invitation_id):
        expired = DoctorHospitalInvitation.objects.filter(
            pk=invitation_id,
            hospital_id=hospital_id,
            status=DoctorHospitalInvitation.Status.PENDING,
            expires_at__lte=timezone.now(),
        ).update(status=DoctorHospitalInvitation.Status.EXPIRED)
        if expired:
            raise ConflictError("Only pending invitations can be cancelled.")
        with transaction.atomic():
            invitation = DoctorHospitalInvitation.objects.select_for_update().select_related("hospital", "doctor__user").get(
                pk=invitation_id,
                hospital_id=hospital_id,
            )
            if invitation.status == DoctorHospitalInvitation.Status.PENDING and invitation.expires_at <= timezone.now():
                raise ConflictError("Only pending invitations can be cancelled.")
            if invitation.status != DoctorHospitalInvitation.Status.PENDING:
                raise ConflictError("Only pending invitations can be cancelled.")
            invitation.status = DoctorHospitalInvitation.Status.CANCELLED
            invitation.cancelled_at = timezone.now()
            invitation.cancelled_by = request.user
            invitation.save(update_fields=["status", "cancelled_at", "cancelled_by", "updated_at"])
        email_sent = send_invitation_email(invitation, "cancelled")
        response_data = DoctorHospitalInvitationSerializer(invitation).data
        response_data["email_notification_sent"] = email_sent
        return Response(response_data)


class DoctorInvitationListView(generics.ListAPIView):
    permission_classes = [IsDoctor]
    serializer_class = DoctorHospitalInvitationSerializer

    def get_queryset(self):
        queryset = DoctorHospitalInvitation.objects.filter(doctor__user=self.request.user).select_related(
            "hospital", "doctor__user", "department"
        )
        expire_pending_invitations(queryset)
        status_filter = self.request.query_params.get("status", "").strip()
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset


class DoctorRespondInvitationView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, invitation_id):
        action = request.data.get("action")
        if action not in ("accept", "reject"):
            raise serializers.ValidationError({"action": "Choose accept or reject."})
        reason = str(request.data.get("reason", "")).strip()
        if action == "reject" and not reason:
            raise serializers.ValidationError({"reason": "A rejection reason is required."})
        expired = DoctorHospitalInvitation.objects.filter(
            pk=invitation_id,
            doctor__user=request.user,
            status=DoctorHospitalInvitation.Status.PENDING,
            expires_at__lte=timezone.now(),
        ).update(status=DoctorHospitalInvitation.Status.EXPIRED)
        if expired:
            raise ConflictError("This invitation is no longer pending.")
        try:
            with transaction.atomic():
                invitation = DoctorHospitalInvitation.objects.select_for_update().select_related(
                    "hospital", "doctor__user", "department"
                ).get(pk=invitation_id, doctor__user=request.user)
                if invitation.status == DoctorHospitalInvitation.Status.PENDING and invitation.expires_at <= timezone.now():
                    raise ConflictError("This invitation is no longer pending.")
                if invitation.status != DoctorHospitalInvitation.Status.PENDING:
                    raise ConflictError("This invitation is no longer pending.")
                if not invitation.hospital.status == Hospital.Status.APPROVED:
                    raise ConflictError("The hospital is no longer eligible to receive affiliations.")
                previous_status = invitation.status
                if action == "accept":
                    if not invitation.doctor.is_active or not invitation.doctor.user.is_active or invitation.doctor.user.activation_required:
                        raise ConflictError("The doctor account is not active.")
                    if invitation.doctor.verification_status != DoctorProfile.VerificationStatus.APPROVED:
                        raise ConflictError("The doctor is not professionally verified.")
                    affiliation, created = DoctorHospitalAffiliation.objects.select_for_update().get_or_create(
                        doctor=invitation.doctor,
                        hospital=invitation.hospital,
                        defaults={
                            "department": invitation.department,
                            "designation": invitation.designation,
                            "status": DoctorHospitalAffiliation.Status.PENDING,
                            "invitation": invitation,
                        },
                    )
                    if not created:
                        if affiliation.status in ("pending", "approved", "ending_requested", "ending_disputed") and affiliation.is_active:
                            raise ConflictError("An active affiliation already exists for this hospital.")
                        affiliation.department = invitation.department
                        affiliation.designation = invitation.designation
                        affiliation.status = DoctorHospitalAffiliation.Status.PENDING
                        affiliation.is_active = True
                        affiliation.invitation = invitation
                        affiliation.rejection_reason = ""
                        affiliation.save(update_fields=["department", "designation", "status", "is_active", "invitation", "rejection_reason", "updated_at"])
                    DoctorAffiliationEvent.objects.create(
                        affiliation=affiliation,
                        previous_status="",
                        new_status=DoctorHospitalAffiliation.Status.PENDING,
                        reason="Affiliation request created after the doctor accepted a hospital invitation.",
                        actor=request.user,
                    )
                    invitation.status = DoctorHospitalInvitation.Status.ACCEPTED
                else:
                    invitation.status = DoctorHospitalInvitation.Status.REJECTED
                invitation.responded_at = timezone.now()
                invitation.responded_by = request.user
                invitation.response_reason = reason
                invitation.save(update_fields=["status", "responded_at", "responded_by", "response_reason", "updated_at"])
        except DoctorHospitalInvitation.DoesNotExist as exc:
            raise Http404 from exc
        email_sent = send_invitation_email(invitation, "accepted" if action == "accept" else "rejected")
        response_data = DoctorHospitalInvitationSerializer(invitation).data
        response_data["email_notification_sent"] = email_sent
        return Response(response_data)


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


def record_affiliation_event(affiliation, previous_status, reason, actor):
    DoctorAffiliationEvent.objects.create(
        affiliation=affiliation,
        previous_status=previous_status,
        new_status=affiliation.status,
        reason=reason,
        actor=actor,
    )


def end_affiliation_request(affiliation, actor, reason):
    if affiliation.status != DoctorHospitalAffiliation.Status.APPROVED or not affiliation.is_active:
        raise ConflictError("Only active approved affiliations can be ended.")
    previous_status = affiliation.status
    affiliation.status = DoctorHospitalAffiliation.Status.ENDING_REQUESTED
    affiliation.ending_requested_by = actor
    affiliation.ending_requested_at = timezone.now()
    affiliation.ending_reason = reason
    affiliation.ending_resolved_by = None
    affiliation.ending_resolved_at = None
    affiliation.save(
        update_fields=[
            "status",
            "ending_requested_by",
            "ending_requested_at",
            "ending_reason",
            "ending_resolved_by",
            "ending_resolved_at",
            "updated_at",
        ]
    )
    record_affiliation_event(affiliation, previous_status, reason, actor)


class DoctorRequestAffiliationEndView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, affiliation_id):
        serializer = AffiliationEndingRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                affiliation = DoctorHospitalAffiliation.objects.select_for_update().get(
                    pk=affiliation_id,
                    doctor__user=request.user,
                )
                end_affiliation_request(affiliation, request.user, serializer.validated_data["reason"])
        except DoctorHospitalAffiliation.DoesNotExist as exc:
            raise Http404 from exc
        return Response(DoctorAffiliationSerializer(affiliation).data)


class HospitalRequestAffiliationEndView(APIView):
    permission_classes = [IsHospitalManager]

    def post(self, request, hospital_id, request_id):
        serializer = AffiliationEndingRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                affiliation = DoctorHospitalAffiliation.objects.select_for_update().get(
                    pk=request_id,
                    hospital_id=hospital_id,
                )
                if affiliation.doctor.user_id == request.user.pk:
                    from rest_framework.exceptions import PermissionDenied

                    raise PermissionDenied("A doctor cannot act as the hospital on their own affiliation.")
                end_affiliation_request(affiliation, request.user, serializer.validated_data["reason"])
        except DoctorHospitalAffiliation.DoesNotExist as exc:
            raise Http404 from exc
        return Response(
            HospitalAdminAffiliationRequestSerializer(
                affiliation,
                context={"request": request},
            ).data
        )


class DoctorRespondAffiliationEndView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, affiliation_id):
        serializer = AffiliationEndingResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                affiliation = DoctorHospitalAffiliation.objects.select_for_update().get(
                    pk=affiliation_id,
                    doctor__user=request.user,
                )
                if affiliation.status != DoctorHospitalAffiliation.Status.ENDING_REQUESTED:
                    raise ConflictError("This affiliation has no ending request awaiting a response.")
                if affiliation.ending_requested_by_id == request.user.pk:
                    raise ConflictError("The party that requested ending the affiliation cannot respond to its own request.")
                previous_status = affiliation.status
                if serializer.validated_data["action"] == "dispute":
                    affiliation.status = DoctorHospitalAffiliation.Status.ENDING_DISPUTED
                    reason = serializer.validated_data["reason"]
                else:
                    affiliation.status = DoctorHospitalAffiliation.Status.REVOKED
                    affiliation.is_active = False
                    affiliation.ending_resolved_by = request.user
                    affiliation.ending_resolved_at = timezone.now()
                    reason = "Doctor confirmed the affiliation ending."
                affiliation.save(
                    update_fields=[
                        "status",
                        "is_active",
                        "ending_resolved_by",
                        "ending_resolved_at",
                        "updated_at",
                    ]
                )
                record_affiliation_event(affiliation, previous_status, reason, request.user)
        except DoctorHospitalAffiliation.DoesNotExist as exc:
            raise Http404 from exc
        return Response(DoctorAffiliationSerializer(affiliation).data)


class HospitalRespondAffiliationEndView(APIView):
    permission_classes = [IsHospitalManager]

    def post(self, request, hospital_id, request_id):
        serializer = AffiliationEndingResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                affiliation = DoctorHospitalAffiliation.objects.select_for_update().get(
                    pk=request_id,
                    hospital_id=hospital_id,
                )
                if affiliation.status != DoctorHospitalAffiliation.Status.ENDING_REQUESTED:
                    raise ConflictError("This affiliation has no ending request awaiting a response.")
                if affiliation.ending_requested_by_id == request.user.pk:
                    raise ConflictError("The party that requested ending the affiliation cannot respond to its own request.")
                previous_status = affiliation.status
                if serializer.validated_data["action"] == "dispute":
                    affiliation.status = DoctorHospitalAffiliation.Status.ENDING_DISPUTED
                    reason = serializer.validated_data["reason"]
                else:
                    affiliation.status = DoctorHospitalAffiliation.Status.REVOKED
                    affiliation.is_active = False
                    affiliation.ending_resolved_by = request.user
                    affiliation.ending_resolved_at = timezone.now()
                    reason = "Hospital confirmed the affiliation ending."
                affiliation.save(
                    update_fields=[
                        "status",
                        "is_active",
                        "ending_resolved_by",
                        "ending_resolved_at",
                        "updated_at",
                    ]
                )
                record_affiliation_event(affiliation, previous_status, reason, request.user)
        except DoctorHospitalAffiliation.DoesNotExist as exc:
            raise Http404 from exc
        return Response(
            HospitalAdminAffiliationRequestSerializer(
                affiliation,
                context={"request": request},
            ).data
        )


class PlatformAffiliationEndingDisputesView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = HospitalAffiliationRequestSerializer

    def get_queryset(self):
        return DoctorHospitalAffiliation.objects.filter(
            status=DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
        ).select_related("doctor", "hospital", "department", "ending_requested_by")


class ResolveAffiliationEndingDisputeView(APIView):
    permission_classes = [IsPlatformAdmin]

    def post(self, request, affiliation_id):
        serializer = AffiliationEndingResolutionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                affiliation = DoctorHospitalAffiliation.objects.select_for_update().get(pk=affiliation_id)
                if affiliation.status != DoctorHospitalAffiliation.Status.ENDING_DISPUTED:
                    raise ConflictError("Only disputed affiliation endings can be resolved.")
                previous_status = affiliation.status
                if serializer.validated_data["action"] == "end":
                    affiliation.status = DoctorHospitalAffiliation.Status.REVOKED
                    affiliation.is_active = False
                else:
                    affiliation.status = DoctorHospitalAffiliation.Status.APPROVED
                    affiliation.is_active = True
                affiliation.ending_resolved_by = request.user
                affiliation.ending_resolved_at = timezone.now()
                affiliation.save(
                    update_fields=[
                        "status",
                        "is_active",
                        "ending_resolved_by",
                        "ending_resolved_at",
                        "updated_at",
                    ]
                )
                record_affiliation_event(
                    affiliation,
                    previous_status,
                    f"Platform Admin resolution: {serializer.validated_data['reason']}",
                    request.user,
                )
        except DoctorHospitalAffiliation.DoesNotExist as exc:
            raise Http404 from exc
        return Response(HospitalAffiliationRequestSerializer(affiliation).data)


class HospitalDoctorRequestsView(generics.ListAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalAdminAffiliationRequestSerializer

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
    serializer_class = HospitalAdminAffiliationRequestSerializer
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
        return Response(HospitalAdminAffiliationRequestSerializer(affiliation).data)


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
            status__in=(
                DoctorHospitalAffiliation.Status.APPROVED,
                DoctorHospitalAffiliation.Status.ENDING_REQUESTED,
                DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
            ),
            is_active=True,
            hospital__status=Hospital.Status.APPROVED,
        ).select_related("hospital", "department")
        return DoctorProfile.objects.filter(
            affiliations__hospital_id=hospital_id,
            affiliations__status__in=(
                DoctorHospitalAffiliation.Status.APPROVED,
                DoctorHospitalAffiliation.Status.ENDING_REQUESTED,
                DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
            ),
            affiliations__is_active=True,
            affiliations__hospital__status=Hospital.Status.APPROVED,
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
            is_active=True,
            user__is_active=True,
        ).distinct().prefetch_related(
            Prefetch("affiliations", queryset=approved_affiliations, to_attr="hospital_affiliations")
        )


class HospitalDoctorListingsView(generics.ListCreateAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalDoctorListingSerializer

    def get_queryset(self):
        return HospitalDoctorListing.objects.filter(
            hospital_id=self.kwargs["hospital_id"],
        ).select_related("hospital", "department", "linked_doctor__user")

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["hospital"] = get_object_or_404(Hospital, pk=self.kwargs["hospital_id"])
        return context

    def perform_create(self, serializer):
        hospital = get_object_or_404(Hospital, pk=self.kwargs["hospital_id"])
        try:
            with transaction.atomic():
                listing = serializer.save(
                    hospital=hospital,
                    created_by=self.request.user,
                    updated_by=self.request.user,
                )
                HospitalDoctorListingAudit.objects.create(
                    listing=listing,
                    hospital=hospital,
                    action=HospitalDoctorListingAudit.Action.CREATE,
                    actor=self.request.user,
                    reason=str(self.request.data.get("reason", "")).strip(),
                )
        except IntegrityError as exc:
            raise ConflictError("An active doctor listing with this name already exists at this hospital.") from exc


class HospitalDoctorListingDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalDoctorListingSerializer
    lookup_url_kwarg = "listing_id"

    def get_queryset(self):
        return HospitalDoctorListing.objects.filter(
            hospital_id=self.kwargs["hospital_id"],
        ).select_related("hospital", "department", "linked_doctor__user")

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["hospital"] = get_object_or_404(Hospital, pk=self.kwargs["hospital_id"])
        return context

    def perform_update(self, serializer):
        reason = str(serializer.validated_data.pop("reason", "")).strip()
        try:
            with transaction.atomic():
                old_listing = HospitalDoctorListing.objects.select_for_update().get(
                    pk=serializer.instance.pk,
                    hospital_id=self.kwargs["hospital_id"],
                )
                next_is_active = serializer.validated_data.get("is_active", old_listing.is_active)
                if old_listing.is_active and not next_is_active and not reason:
                    raise serializers.ValidationError(
                        {"reason": "A reason is required when deactivating a hospital doctor listing."}
                    )
                listing = serializer.save(updated_by=self.request.user)
                if old_listing.is_active and not listing.is_active:
                    action = HospitalDoctorListingAudit.Action.DEACTIVATE
                elif not old_listing.is_active and listing.is_active:
                    action = HospitalDoctorListingAudit.Action.RESTORE
                else:
                    action = HospitalDoctorListingAudit.Action.EDIT
                HospitalDoctorListingAudit.objects.create(
                    listing=listing,
                    hospital=listing.hospital,
                    action=action,
                    actor=self.request.user,
                    reason=reason,
                )
        except IntegrityError as exc:
            raise ConflictError("The updated listing conflicts with an existing active doctor listing.") from exc


class PublicHospitalDoctorListingsView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicHospitalDoctorListingSerializer

    def get_queryset(self):
        approved_affiliation = DoctorHospitalAffiliation.objects.filter(
            doctor_id=OuterRef("linked_doctor_id"),
            hospital_id=OuterRef("hospital_id"),
            status=DoctorHospitalAffiliation.Status.APPROVED,
            is_active=True,
        )
        queryset = HospitalDoctorListing.objects.filter(
            is_active=True,
            hospital__status=Hospital.Status.APPROVED,
            linked_doctor__isnull=False,
            linked_doctor__verification_status=DoctorProfile.VerificationStatus.APPROVED,
            linked_doctor__is_active=True,
            linked_doctor__user__is_active=True,
            linked_doctor__user__activation_required=False,
            linked_doctor__public_profile_visible=True,
        ).filter(
            Exists(approved_affiliation)
        ).select_related("hospital", "department", "linked_doctor__user")
        params = self.request.query_params
        hospital = params.get("hospital", "").strip()
        city = params.get("city", "").strip()
        name = params.get("name", "").strip()
        specialization = params.get("specialization", "").strip()
        department = params.get("department", "").strip()
        if hospital:
            queryset = queryset.filter(hospital_id=int(hospital)) if hospital.isdigit() else queryset.filter(
                hospital__name__icontains=hospital
            )
        if city:
            queryset = queryset.filter(hospital__city__icontains=city)
        if name:
            queryset = queryset.filter(display_name__icontains=name)
        if specialization:
            queryset = queryset.filter(specialization__icontains=specialization)
        if department:
            queryset = queryset.filter(department_id=int(department)) if department.isdigit() else queryset.filter(
                department__name__icontains=department
            )
        return queryset.distinct().order_by("display_name", "id")


def record_listing_claim_event(claim, previous_status, reason, actor, hospital_decision=""):
    DoctorListingClaimEvent.objects.create(
        claim=claim,
        previous_status=previous_status,
        new_status=claim.status,
        hospital_decision=hospital_decision,
        reason=reason,
        actor=actor,
    )


def record_listing_audit(listing, action, actor, reason=""):
    if listing.hospital_id is None:
        raise ValueError("Hospital doctor listing must belong to a hospital.")
    HospitalDoctorListingAudit.objects.create(
        listing=listing,
        hospital=listing.hospital,
        action=action,
        actor=actor,
        reason=reason,
    )


class DoctorListingClaimsView(generics.ListAPIView):
    permission_classes = [IsDoctor]
    serializer_class = DoctorListingClaimSerializer

    def get_queryset(self):
        return DoctorListingClaim.objects.filter(
            doctor__user=self.request.user,
        ).select_related(
            "listing__hospital",
            "listing__department",
        ).prefetch_related("events").order_by("-created_at", "-id")

    def post(self, request, *args, **kwargs):
        serializer = DoctorListingClaimCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                listing = HospitalDoctorListing.objects.select_for_update().select_related(
                    "hospital",
                ).get(
                    pk=serializer.validated_data["listing"].pk,
                    is_active=True,
                    hospital__status=Hospital.Status.APPROVED,
                )
                if listing.linked_doctor_id:
                    raise ConflictError("This hospital listing has already been claimed.")
                doctor = doctor_profile_for_user(request.user)
                claim = DoctorListingClaim.objects.create(
                    doctor=doctor,
                    listing=listing,
                    claim_reason=serializer.validated_data.get("reason", ""),
                )
                record_listing_claim_event(
                    claim,
                    "",
                    claim.claim_reason or "Doctor submitted a listing claim.",
                    request.user,
                )
        except HospitalDoctorListing.DoesNotExist as exc:
            raise Http404 from exc
        except IntegrityError as exc:
            raise ConflictError("This listing already has an active claim.") from exc
        return Response(
            DoctorListingClaimSerializer(claim).data,
            status=status.HTTP_201_CREATED,
        )


class CancelDoctorListingClaimView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, claim_id):
        claim_stub = get_object_or_404(
            DoctorListingClaim.objects.filter(doctor__user=request.user),
            pk=claim_id,
        )
        with transaction.atomic():
            HospitalDoctorListing.objects.select_for_update().get(pk=claim_stub.listing_id)
            claim = DoctorListingClaim.objects.select_for_update().select_related(
                "listing__hospital",
            ).get(pk=claim_id, doctor__user=request.user)
            if claim.status != DoctorListingClaim.Status.PENDING:
                raise ConflictError("Only pending listing claims can be cancelled.")
            previous_status = claim.status
            claim.status = DoctorListingClaim.Status.CANCELLED
            claim.save(update_fields=["status", "updated_at"])
            record_listing_claim_event(
                claim,
                previous_status,
                "Doctor cancelled the listing claim.",
                request.user,
            )
        return Response(DoctorListingClaimSerializer(claim).data)


class ResubmitDoctorListingClaimView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, claim_id):
        serializer = DoctorListingClaimResubmitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        claim_stub = get_object_or_404(
            DoctorListingClaim.objects.filter(doctor__user=request.user),
            pk=claim_id,
        )
        try:
            with transaction.atomic():
                listing = HospitalDoctorListing.objects.select_for_update().select_related(
                    "hospital",
                ).get(pk=claim_stub.listing_id)
                claim = DoctorListingClaim.objects.select_for_update().get(
                    pk=claim_id,
                    doctor__user=request.user,
                )
                if claim.status not in (
                    DoctorListingClaim.Status.REJECTED,
                    DoctorListingClaim.Status.CANCELLED,
                ):
                    raise ConflictError("Only rejected or cancelled listing claims can be resubmitted.")
                if not listing.is_active or listing.hospital.status != Hospital.Status.APPROVED:
                    raise ConflictError("This hospital listing is no longer available for claims.")
                if listing.linked_doctor_id:
                    raise ConflictError("This hospital listing has already been claimed.")
                if DoctorListingClaim.objects.filter(
                    doctor=claim.doctor,
                    listing=listing,
                    status__in=(
                        DoctorListingClaim.Status.PENDING,
                        DoctorListingClaim.Status.DISPUTED,
                    ),
                ).exists():
                    raise ConflictError("This listing already has an active claim.")
                new_claim = DoctorListingClaim.objects.create(
                    doctor=claim.doctor,
                    listing=listing,
                    previous_claim=claim,
                    claim_reason=serializer.validated_data["reason"],
                    status=DoctorListingClaim.Status.PENDING,
                )
                record_listing_claim_event(
                    new_claim,
                    "",
                    new_claim.claim_reason,
                    request.user,
                )
        except IntegrityError as exc:
            raise ConflictError("This listing already has an active claim.") from exc
        return Response(DoctorListingClaimSerializer(new_claim).data, status=status.HTTP_201_CREATED)


class DisputeDoctorListingClaimView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, claim_id):
        decision = DoctorDecisionSerializer(data=request.data, context={"require_reason": True})
        decision.is_valid(raise_exception=True)
        claim_stub = get_object_or_404(
            DoctorListingClaim.objects.filter(doctor__user=request.user),
            pk=claim_id,
        )
        try:
            with transaction.atomic():
                listing = HospitalDoctorListing.objects.select_for_update().get(pk=claim_stub.listing_id)
                claim = DoctorListingClaim.objects.select_for_update().get(
                    pk=claim_id,
                    doctor__user=request.user,
                )
                if claim.status != DoctorListingClaim.Status.REJECTED:
                    raise ConflictError("Only rejected claims can be disputed.")
                if listing.linked_doctor_id:
                    raise ConflictError("This hospital listing is already linked to a doctor.")
                if DoctorListingClaim.objects.filter(
                    listing_id=listing.pk,
                    status__in=(
                        DoctorListingClaim.Status.PENDING,
                        DoctorListingClaim.Status.DISPUTED,
                    ),
                ).exclude(pk=claim.pk).exists():
                    raise ConflictError("Another active claim already exists for this hospital listing.")
                previous_status = claim.status
                claim.status = DoctorListingClaim.Status.DISPUTED
                claim.dispute_reason = decision.validated_data["reason"]
                claim.disputed_by = request.user
                claim.disputed_at = timezone.now()
                claim.save(
                    update_fields=[
                        "status",
                        "dispute_reason",
                        "disputed_by",
                        "disputed_at",
                        "updated_at",
                    ]
                )
                record_listing_claim_event(
                    claim,
                    previous_status,
                    claim.dispute_reason,
                    request.user,
                    hospital_decision=claim.hospital_decision,
                )
        except IntegrityError as exc:
            raise ConflictError("Another active claim already exists for this hospital listing.") from exc
        return Response(DoctorListingClaimSerializer(claim).data)


class HospitalDoctorListingClaimsView(generics.ListAPIView):
    permission_classes = [IsHospitalManager]
    serializer_class = HospitalDoctorListingClaimSerializer

    def get_queryset(self):
        queryset = DoctorListingClaim.objects.filter(
            listing__hospital_id=self.kwargs["hospital_id"],
        ).select_related(
            "doctor",
            "listing__hospital",
            "listing__department",
            "hospital_decided_by",
        ).prefetch_related("events")
        requested_status = self.request.query_params.get("status", "").strip()
        if requested_status:
            valid = {value for value, _ in DoctorListingClaim.Status.choices}
            if requested_status not in valid:
                raise serializers.ValidationError(
                    {"status": f"Choose one of: {', '.join(sorted(valid))}."}
                )
            queryset = queryset.filter(status=requested_status)
        return queryset.order_by("-created_at", "-id")


class HospitalDoctorListingClaimDecisionView(APIView):
    permission_classes = [IsHospitalManager]
    hospital_decision = ""
    require_reason = False

    def post(self, request, hospital_id, claim_id):
        decision = DoctorDecisionSerializer(
            data=request.data,
            context={"require_reason": self.require_reason},
        )
        decision.is_valid(raise_exception=True)
        reason = decision.validated_data.get("reason", "")
        claim_stub = get_object_or_404(
            DoctorListingClaim.objects.filter(listing__hospital_id=hospital_id),
            pk=claim_id,
        )
        try:
            with transaction.atomic():
                listing = HospitalDoctorListing.objects.select_for_update().select_related(
                    "hospital",
                ).get(pk=claim_stub.listing_id, hospital_id=hospital_id)
                claim = DoctorListingClaim.objects.select_for_update().select_related(
                    "doctor__user",
                ).get(pk=claim_id, listing_id=listing.pk)
                if claim.status != DoctorListingClaim.Status.PENDING:
                    raise ConflictError("Only pending listing claims can be reviewed.")
                if claim.doctor.user_id == request.user.pk:
                    from rest_framework.exceptions import PermissionDenied

                    raise PermissionDenied("A doctor cannot review their own listing claim.")
                if listing.hospital.status != Hospital.Status.APPROVED or not listing.is_active:
                    raise ConflictError("The hospital listing is not active and approved.")
                previous_status = claim.status
                if self.hospital_decision == DoctorListingClaim.HospitalDecision.APPROVED:
                    if listing.linked_doctor_id:
                        raise ConflictError("This hospital listing has already been claimed.")
                    if HospitalDoctorListing.objects.filter(
                        hospital_id=hospital_id,
                        linked_doctor_id=claim.doctor_id,
                        is_active=True,
                    ).exclude(pk=listing.pk).exists():
                        raise ConflictError("This doctor already has an active listing at this hospital.")
                    listing.linked_doctor = claim.doctor
                    listing.updated_by = request.user
                    listing.save(update_fields=["linked_doctor", "updated_by", "updated_at"])
                    record_listing_audit(
                        listing,
                        HospitalDoctorListingAudit.Action.CLAIM_LINK,
                        request.user,
                        reason or "Hospital approved the doctor listing claim.",
                    )
                    claim.status = DoctorListingClaim.Status.APPROVED
                else:
                    claim.status = DoctorListingClaim.Status.REJECTED
                claim.hospital_decision = self.hospital_decision
                claim.hospital_decision_reason = reason
                claim.hospital_decided_by = request.user
                claim.hospital_decided_at = timezone.now()
                claim.save(
                    update_fields=[
                        "status",
                        "hospital_decision",
                        "hospital_decision_reason",
                        "hospital_decided_by",
                        "hospital_decided_at",
                        "updated_at",
                    ]
                )
                record_listing_claim_event(
                    claim,
                    previous_status,
                    reason or f"Hospital {self.hospital_decision} the listing claim.",
                    request.user,
                    hospital_decision=self.hospital_decision,
                )
        except DoctorListingClaim.DoesNotExist as exc:
            raise Http404 from exc
        except IntegrityError as exc:
            raise ConflictError("The listing could not be linked because an active duplicate exists.") from exc
        return Response(HospitalDoctorListingClaimSerializer(claim).data)


class ApproveHospitalDoctorListingClaimView(HospitalDoctorListingClaimDecisionView):
    hospital_decision = DoctorListingClaim.HospitalDecision.APPROVED


class RejectHospitalDoctorListingClaimView(HospitalDoctorListingClaimDecisionView):
    hospital_decision = DoctorListingClaim.HospitalDecision.REJECTED
    require_reason = True


class PlatformDoctorListingClaimDisputesView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = PlatformDoctorListingClaimSerializer

    def get_queryset(self):
        return DoctorListingClaim.objects.filter(
            status=DoctorListingClaim.Status.DISPUTED,
        ).select_related(
            "doctor",
            "listing__hospital",
            "listing__department",
            "disputed_by",
            "resolved_by",
        ).prefetch_related("events").order_by("-created_at", "-id")


class ResolveDoctorListingClaimDisputeView(APIView):
    permission_classes = [IsPlatformAdmin]

    def post(self, request, claim_id):
        decision = DoctorListingClaimDisputeResolutionSerializer(data=request.data)
        decision.is_valid(raise_exception=True)
        reason = decision.validated_data["reason"]
        claim_stub = get_object_or_404(DoctorListingClaim, pk=claim_id)
        try:
            with transaction.atomic():
                listing = HospitalDoctorListing.objects.select_for_update().select_related(
                    "hospital",
                ).get(pk=claim_stub.listing_id)
                claim = DoctorListingClaim.objects.select_for_update().select_related(
                    "doctor",
                ).get(pk=claim_id)
                if claim.status != DoctorListingClaim.Status.DISPUTED:
                    raise ConflictError("Only disputed listing claims can be resolved.")
                if decision.validated_data["decision"] == DoctorListingClaim.Status.APPROVED:
                    if not listing.is_active or listing.hospital.status != Hospital.Status.APPROVED:
                        raise ConflictError("The hospital listing is no longer available for approval.")
                    if listing.linked_doctor_id:
                        raise ConflictError("This hospital listing has already been linked.")
                    if DoctorListingClaim.objects.filter(
                        listing_id=listing.pk,
                        status__in=(
                            DoctorListingClaim.Status.PENDING,
                            DoctorListingClaim.Status.DISPUTED,
                        ),
                    ).exclude(pk=claim.pk).exists():
                        raise ConflictError("Another active claim already exists for this hospital listing.")
                    if HospitalDoctorListing.objects.filter(
                        hospital_id=listing.hospital_id,
                        linked_doctor_id=claim.doctor_id,
                        is_active=True,
                    ).exclude(pk=listing.pk).exists():
                        raise ConflictError("This doctor already has an active listing at this hospital.")
                    listing.linked_doctor = claim.doctor
                    listing.updated_by = request.user
                    listing.save(update_fields=["linked_doctor", "updated_by", "updated_at"])
                    record_listing_audit(
                        listing,
                        HospitalDoctorListingAudit.Action.CLAIM_LINK,
                        request.user,
                        reason,
                    )
                previous_status = claim.status
                claim.status = decision.validated_data["decision"]
                claim.resolution_reason = reason
                claim.resolved_by = request.user
                claim.resolved_at = timezone.now()
                claim.save(
                    update_fields=[
                        "status",
                        "resolution_reason",
                        "resolved_by",
                        "resolved_at",
                        "updated_at",
                    ]
                )
                record_listing_claim_event(
                    claim,
                    previous_status,
                    f"Platform Admin resolution: {reason}",
                    request.user,
                    hospital_decision=claim.hospital_decision,
                )
        except IntegrityError as exc:
            raise ConflictError("The listing could not be linked because an active duplicate exists.") from exc
        return Response(PlatformDoctorListingClaimSerializer(claim).data)


def public_hospital_listing_subquery(**filters):
    approved_affiliation = DoctorHospitalAffiliation.objects.filter(
        doctor_id=OuterRef("linked_doctor_id"),
        hospital_id=OuterRef("hospital_id"),
        status=DoctorHospitalAffiliation.Status.APPROVED,
        is_active=True,
        hospital__status=Hospital.Status.APPROVED,
    )
    return HospitalDoctorListing.objects.filter(
        linked_doctor_id=OuterRef("pk"),
        is_active=True,
        linked_doctor__verification_status=DoctorProfile.VerificationStatus.APPROVED,
        linked_doctor__is_active=True,
        linked_doctor__user__is_active=True,
        linked_doctor__user__activation_required=False,
        linked_doctor__public_profile_visible=True,
        hospital__status=Hospital.Status.APPROVED,
        **filters,
    ).filter(Exists(approved_affiliation))


def public_doctor_queryset():
    public_affiliations = DoctorHospitalAffiliation.objects.filter(
        status__in=(
            DoctorHospitalAffiliation.Status.APPROVED,
            DoctorHospitalAffiliation.Status.ENDING_REQUESTED,
            DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
        ),
        is_active=True,
        hospital__status=Hospital.Status.APPROVED,
    ).select_related("hospital", "department")
    public_hospital_listings = HospitalDoctorListing.objects.filter(
        is_active=True,
        linked_doctor__isnull=False,
        linked_doctor__verification_status=DoctorProfile.VerificationStatus.APPROVED,
        linked_doctor__is_active=True,
        linked_doctor__user__is_active=True,
        linked_doctor__user__activation_required=False,
        linked_doctor__public_profile_visible=True,
        hospital__status=Hospital.Status.APPROVED,
        linked_doctor__affiliations__hospital_id=F("hospital_id"),
        linked_doctor__affiliations__status=DoctorHospitalAffiliation.Status.APPROVED,
        linked_doctor__affiliations__is_active=True,
        linked_doctor__affiliations__hospital__status=Hospital.Status.APPROVED,
    ).select_related("hospital", "department", "linked_doctor", "linked_doctor__user").distinct()
    return DoctorProfile.objects.filter(
        verification_status=DoctorProfile.VerificationStatus.APPROVED,
        is_active=True,
        user__is_active=True,
        user__activation_required=False,
        public_profile_visible=True,
    ).select_related("user").prefetch_related(
        Prefetch("affiliations", queryset=public_affiliations, to_attr="public_affiliations"),
        Prefetch("hospital_listings", queryset=public_hospital_listings, to_attr="public_hospital_listings"),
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
        state = params.get("state", "").strip()
        if name:
            queryset = queryset.filter(display_name__icontains=name)
        if specialization:
            queryset = queryset.filter(specialization__icontains=specialization)
        affiliation_filters = {}
        listing_filters = {}
        if hospital:
            if hospital.isdigit():
                affiliation_filters["hospital_id"] = int(hospital)
                listing_filters["hospital_id"] = int(hospital)
            else:
                affiliation_filters["hospital__name__icontains"] = hospital
                listing_filters["hospital__name__icontains"] = hospital
        if department:
            if department.isdigit():
                affiliation_filters["department_id"] = int(department)
                listing_filters["department_id"] = int(department)
            else:
                affiliation_filters["department__name__icontains"] = department
                listing_filters["department__name__icontains"] = department
        if city:
            affiliation_filters["hospital__city__icontains"] = city
            listing_filters["hospital__city__icontains"] = city
        if state:
            affiliation_filters["hospital__state__icontains"] = state
            listing_filters["hospital__state__icontains"] = state
        has_hospital_or_department = bool(hospital or department)
        if affiliation_filters:
            matching_affiliation = DoctorHospitalAffiliation.objects.filter(
                doctor_id=OuterRef("pk"),
                status=DoctorHospitalAffiliation.Status.APPROVED,
                is_active=True,
                hospital__status=Hospital.Status.APPROVED,
                **affiliation_filters,
            )
            matching_listing = public_hospital_listing_subquery(**listing_filters)
            association_match = Exists(matching_affiliation) | Exists(matching_listing)
            if has_hospital_or_department:
                queryset = queryset.filter(association_match)
            else:
                practice_match = Q()
                if city:
                    practice_match &= Q(practice_city__icontains=city)
                if state:
                    practice_match &= Q(practice_state__icontains=state)
                queryset = queryset.filter(practice_match | association_match)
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
        return queryset.distinct().order_by(orderings[ordering], "id")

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
        delivery_result = {"sent": None}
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
                if self.target_status == DoctorProfile.VerificationStatus.APPROVED:
                    doctor.public_profile_visible = True
                else:
                    doctor.public_profile_visible = False
                doctor.reviewed_at = timezone.now()
                doctor.reviewed_by = request.user
                doctor.rejection_reason = reason if self.target_status == DoctorProfile.VerificationStatus.REJECTED else ""
                doctor.save(
                    update_fields=[
                        "verification_status",
                        "public_profile_visible",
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
                if (
                    self.target_status == DoctorProfile.VerificationStatus.APPROVED
                    and doctor.user.activation_required
                ):
                    activation_user = User.objects.select_for_update().get(pk=doctor.user_id)
                    if not activation_is_eligible(
                        activation_user,
                        AccountActivationToken.Purpose.DOCTOR,
                    ):
                        raise ConflictError("This doctor account is not eligible for activation.")
                    raw_token = issue_account_activation(
                        activation_user,
                        AccountActivationToken.Purpose.DOCTOR,
                    )
                    transaction.on_commit(lambda: delivery_result.update(
                        sent=send_account_activation_email(
                            activation_user,
                            AccountActivationToken.Purpose.DOCTOR,
                            raw_token,
                        )
                    ))
        except DoctorProfile.DoesNotExist as exc:
            from django.http import Http404

            raise Http404 from exc
        response_data = PlatformDoctorSerializer(doctor).data
        if delivery_result["sent"] is False:
            response_data["activation_email_sent"] = False
        return Response(response_data)


class ApproveDoctorRegistrationView(PlatformDoctorDecisionView):
    target_status = DoctorProfile.VerificationStatus.APPROVED


class ResendDoctorActivationView(APIView):
    permission_classes = [IsPlatformAdmin]

    def post(self, request, doctor_id):
        delivery_result = {"sent": None}
        try:
            with transaction.atomic():
                doctor = DoctorProfile.objects.select_for_update().get(pk=doctor_id)
                activation_user = User.objects.select_for_update().get(pk=doctor.user_id)
                if doctor.verification_status != DoctorProfile.VerificationStatus.APPROVED:
                    raise ConflictError("Only approved doctor accounts can receive an activation email.")
                if not activation_is_eligible(
                    activation_user,
                    AccountActivationToken.Purpose.DOCTOR,
                ):
                    raise ConflictError("This doctor account is not eligible for activation.")
                wait = activation_resend_wait_seconds(
                    activation_user,
                    AccountActivationToken.Purpose.DOCTOR,
                )
                if wait:
                    raise Throttled(
                        wait=wait,
                        detail="An activation email was sent recently. Please wait before requesting another.",
                    )
                raw_token = issue_account_activation(
                    activation_user,
                    AccountActivationToken.Purpose.DOCTOR,
                )
                transaction.on_commit(lambda: delivery_result.update(
                    sent=send_account_activation_email(
                        activation_user,
                        AccountActivationToken.Purpose.DOCTOR,
                        raw_token,
                    )
                ))
        except DoctorProfile.DoesNotExist as exc:
            from django.http import Http404

            raise Http404 from exc
        except User.DoesNotExist as exc:
            from django.http import Http404

            raise Http404 from exc

        if delivery_result["sent"] is False:
            return Response(
                {"success": False, "message": "Activation email delivery failed. Please retry after the cooldown."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({
            "success": True,
            "message": "Activation email sent to the doctor account email address.",
        })


class RejectDoctorRegistrationView(PlatformDoctorDecisionView):
    target_status = DoctorProfile.VerificationStatus.REJECTED
    require_reason = True


class RequestDoctorInformationView(PlatformDoctorDecisionView):
    target_status = DoctorProfile.VerificationStatus.NEEDS_INFORMATION
    require_reason = True
