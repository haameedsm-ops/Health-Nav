from rest_framework.permissions import BasePermission

from apps.accounts.roles import has_active_role
from apps.hospitals.models import Hospital, HospitalAdminMembership


class IsAuthenticated(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)


class HasRole(BasePermission):
    role = None

    def has_permission(self, request, view):
        role = getattr(view, "required_role", self.role)
        return has_active_role(request.user, role)


class IsPlatformAdmin(HasRole):
    role = "platform_admin"


class IsDoctor(HasRole):
    role = "doctor"

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return bool(request.user.is_active and not request.user.activation_required)


class IsDoctorForVerification(HasRole):
    role = "doctor"


class IsPatient(HasRole):
    role = "patient"


class HasActiveHospitalMembership(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return HospitalAdminMembership.objects.filter(
            user=request.user,
            status=HospitalAdminMembership.Status.ACTIVE,
        ).exists()


class IsHospitalMember(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if not request.user.is_active or request.user.activation_required:
            return False
        hospital_id = view.kwargs.get("hospital_id")
        if hospital_id is None:
            return False
        return HospitalAdminMembership.objects.filter(
            user=request.user,
            hospital_id=hospital_id,
            status=HospitalAdminMembership.Status.ACTIVE,
        ).exists()

    def has_object_permission(self, request, view, obj):
        return HospitalAdminMembership.objects.filter(
            user=request.user,
            hospital_id=obj.pk,
            status=HospitalAdminMembership.Status.ACTIVE,
        ).exists()


class IsHospitalManager(BasePermission):
    message = "Active hospital membership or Platform Admin access to an approved hospital is required."

    def has_permission(self, request, view):
        hospital_id = view.kwargs.get("hospital_id")
        hospital = Hospital.objects.filter(pk=hospital_id).only("status").first()
        if not hospital or hospital.status != Hospital.Status.APPROVED:
            return False
        if not request.user or not request.user.is_authenticated:
            return False
        if not request.user.is_active or request.user.activation_required:
            return False
        if has_active_role(request.user, "platform_admin"):
            return True
        return bool(
            request.user
            and request.user.is_authenticated
            and HospitalAdminMembership.objects.filter(
                user=request.user,
                hospital_id=hospital_id,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).exists()
        )


class CanManageHospitalProfile(IsHospitalMember):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        hospital = Hospital.objects.filter(pk=view.kwargs.get("hospital_id")).first()
        return bool(hospital and hospital.status == Hospital.Status.APPROVED)


def get_authorized_membership(request, hospital=None):
    queryset = HospitalAdminMembership.objects.filter(
        user=request.user,
        status=HospitalAdminMembership.Status.ACTIVE,
    ).select_related("hospital")
    if hospital is not None:
        queryset = queryset.filter(hospital=hospital)
    return queryset.first()


class CanManagePendingHospitalApplication(BasePermission):
    def has_permission(self, request, view):
        hospital_id = view.kwargs.get("hospital_id")
        queryset = HospitalAdminMembership.objects.filter(
            user=request.user,
            status=HospitalAdminMembership.Status.ACTIVE,
        ).select_related("hospital")
        if hospital_id is not None:
            queryset = queryset.filter(hospital_id=hospital_id)
        membership = queryset.first()
        return bool(
            membership
            and membership.hospital.status == Hospital.Status.NEEDS_INFORMATION
        )


class CanManageApprovedHospital(BasePermission):
    def has_permission(self, request, view):
        hospital_id = view.kwargs.get("hospital_id")
        queryset = HospitalAdminMembership.objects.filter(
            user=request.user,
            status=HospitalAdminMembership.Status.ACTIVE,
        ).select_related("hospital")
        if hospital_id is not None:
            queryset = queryset.filter(hospital_id=hospital_id)
        membership = queryset.first()
        return bool(membership and membership.hospital.status == Hospital.Status.APPROVED)