from django.contrib import admin

from .models import (
    DoctorAffiliationEvent,
    DoctorHospitalAffiliation,
    DoctorHospitalInvitation,
    DoctorProfile,
    DoctorVerificationEvent,
)


@admin.register(DoctorProfile)
class DoctorProfileAdmin(admin.ModelAdmin):
    list_display = ("display_name", "specialization", "verification_status", "is_active", "created_at")
    list_filter = ("verification_status", "is_active")
    search_fields = ("display_name", "user__email", "registration_number")


@admin.register(DoctorHospitalAffiliation)
class DoctorHospitalAffiliationAdmin(admin.ModelAdmin):
    list_display = ("doctor", "hospital", "department", "status", "is_active", "requested_at")
    list_filter = ("status", "is_active")
    search_fields = ("doctor__display_name", "hospital__name")


@admin.register(DoctorHospitalInvitation)
class DoctorHospitalInvitationAdmin(admin.ModelAdmin):
    list_display = ("doctor", "hospital", "status", "expires_at", "created_at")
    list_filter = ("status",)
    search_fields = ("doctor__display_name", "hospital__name")
    readonly_fields = ("token_hash",)


@admin.register(DoctorVerificationEvent)
class DoctorVerificationEventAdmin(admin.ModelAdmin):
    list_display = ("doctor", "previous_status", "new_status", "actor", "created_at")
    list_filter = ("previous_status", "new_status")
    search_fields = ("doctor__display_name", "reason", "actor__email")
    readonly_fields = ("doctor", "previous_status", "new_status", "reason", "actor", "created_at")


@admin.register(DoctorAffiliationEvent)
class DoctorAffiliationEventAdmin(admin.ModelAdmin):
    list_display = ("affiliation", "previous_status", "new_status", "actor", "created_at")
    list_filter = ("previous_status", "new_status")
    search_fields = ("affiliation__doctor__display_name", "affiliation__hospital__name", "reason")
    readonly_fields = ("affiliation", "previous_status", "new_status", "reason", "actor", "created_at")
