from django.contrib import admin

from .models import (
    Department,
    DiagnosticTest,
    Facility,
    Hospital,
    HospitalAdminMembership,
    HospitalService,
    HospitalStatusEvent,
)


@admin.register(Hospital)
class HospitalAdmin(admin.ModelAdmin):
    list_display = ("name", "registration_number", "city", "state", "status", "created_at")
    list_filter = ("status", "state")
    search_fields = ("name", "registration_number", "city", "contact_email")


@admin.register(HospitalAdminMembership)
class HospitalAdminMembershipAdmin(admin.ModelAdmin):
    list_display = ("user", "hospital", "status", "granted_by", "created_at")
    list_filter = ("status",)
    search_fields = ("user__email", "hospital__name")


@admin.register(HospitalStatusEvent)
class HospitalStatusEventAdmin(admin.ModelAdmin):
    list_display = ("hospital", "previous_status", "new_status", "actor", "created_at")
    list_filter = ("previous_status", "new_status")
    search_fields = ("hospital__name", "actor__email", "reason")
    readonly_fields = ("hospital", "previous_status", "new_status", "reason", "actor", "created_at")


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("name", "hospital", "head_of_department", "is_active", "created_at")
    list_filter = ("is_active", "hospital")
    search_fields = ("name", "hospital__name")


@admin.register(Facility)
class FacilityAdmin(admin.ModelAdmin):
    list_display = ("name", "hospital", "category", "availability", "is_active")
    list_filter = ("category", "availability", "is_active")
    search_fields = ("name", "hospital__name")


@admin.register(HospitalService)
class HospitalServiceAdmin(admin.ModelAdmin):
    list_display = ("name", "hospital", "category", "price", "currency", "is_available", "is_active")
    list_filter = ("category", "is_available", "is_active")
    search_fields = ("name", "hospital__name")


@admin.register(DiagnosticTest)
class DiagnosticTestAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "hospital", "category", "price", "currency", "is_available", "is_active")
    list_filter = ("category", "is_available", "is_active")
    search_fields = ("name", "code", "hospital__name")
