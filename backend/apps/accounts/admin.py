from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import User, UserRole


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    ordering = ("email",)
    list_display = ("email", "full_name", "is_active", "is_staff", "email_verified_at")
    search_fields = ("email", "full_name", "phone")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Personal info", {"fields": ("full_name", "phone", "email_verified_at")}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Important dates", {"fields": ("last_login", "created_at", "updated_at")}),
    )
    readonly_fields = ("last_login", "created_at", "updated_at")
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "full_name", "password1", "password2")}),
    )


@admin.register(UserRole)
class UserRoleAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "granted_at", "revoked_at", "granted_by")
    list_filter = ("role", "revoked_at")
    search_fields = ("user__email", "user__full_name")
    readonly_fields = ("granted_by",)

    def save_model(self, request, obj, form, change):
        from .roles import has_active_role

        actor = request.user
        if (
            obj.role in (UserRole.Role.DOCTOR, UserRole.Role.PLATFORM_ADMIN)
            and not (actor.is_superuser or has_active_role(actor, "platform_admin"))
        ):
            from django.core.exceptions import PermissionDenied

            raise PermissionDenied("Doctor and Platform Admin roles require authorized staff.")
        obj.granted_by = actor
        super().save_model(request, obj, form, change)
