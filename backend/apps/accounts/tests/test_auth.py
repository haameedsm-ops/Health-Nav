from django.test import TestCase
from django.db import IntegrityError, transaction
from django.core import mail
from django.utils import timezone
from unittest.mock import patch
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from datetime import timedelta
import hashlib
import re

from apps.accounts.activation import issue_account_activation
from apps.accounts.models import AccountActivationToken, PasswordResetToken, User, UserRole
from apps.accounts.roles import active_roles, bootstrap_platform_admin, grant_role, revoke_role
from apps.hospitals.models import Hospital, HospitalAdminMembership
from apps.doctors.models import DoctorProfile


class UserModelTests(TestCase):
    def test_create_user_normalizes_email_and_hashes_password(self):
        user = User.objects.create_user(
            email="  Patient.Example@Example.COM ",
            password="Strong-pass-123",
            full_name="Patient Example",
        )
        self.assertEqual(user.email, "patient.example@example.com")
        self.assertTrue(user.check_password("Strong-pass-123"))
        self.assertFalse(user.password.startswith("Strong"))

    def test_duplicate_email_prevention(self):
        User.objects.create_user(email="duplicate@example.com", password="Strong-pass-123", full_name="First")
        with self.assertRaises(Exception):
            User.objects.create_user(email="DUPLICATE@example.com", password="Strong-pass-123", full_name="Second")

    def test_superuser_creation(self):
        user = User.objects.create_superuser(
            email="admin@example.com",
            password="Strong-pass-123",
        )
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)
        self.assertNotIn("platform_admin", active_roles(user))


class RoleTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="roles@example.com", password="Strong-pass-123", full_name="Roles")

    def test_patient_role_assignment_and_multiple_roles(self):
        grant_role(self.user, "patient")
        grant_role(self.user, "doctor", granted_by=User.objects.create_superuser(
            email="super@example.com",
            password="Strong-pass-123",
            full_name="Super",
        ))
        self.assertEqual(set(active_roles(self.user)), {"patient", "doctor"})

    def test_revoked_role_history_is_retained_when_regranted(self):
        grant_role(self.user, "patient")
        original_grant = UserRole.objects.get(user=self.user, role="patient")
        revoke_role(self.user, "patient")
        self.assertNotIn("patient", active_roles(self.user))
        grant_role(self.user, "patient")
        self.assertIn("patient", active_roles(self.user))
        original_grant.refresh_from_db()
        self.assertIsNotNone(original_grant.revoked_at)
        self.assertEqual(UserRole.objects.filter(user=self.user, role="patient").count(), 2)

    def test_public_role_value_is_restricted_by_service(self):
        with self.assertRaises(ValueError):
            grant_role(self.user, "platform_admin")

    def test_only_one_active_role_per_user_and_role(self):
        UserRole.objects.create(user=self.user, role="patient")
        with self.assertRaises(IntegrityError), transaction.atomic():
            UserRole.objects.create(user=self.user, role="patient")

    def test_revoked_role_history_can_be_retained(self):
        UserRole.objects.create(user=self.user, role="patient", revoked_at=timezone.now())
        UserRole.objects.create(user=self.user, role="patient", revoked_at=timezone.now())
        self.assertEqual(UserRole.objects.filter(user=self.user, role="patient").count(), 2)


class MembershipAndPermissionTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="hospital@example.com", password="Strong-pass-123", full_name="Admin")
        self.pending = Hospital.objects.create(
            name="Demo Pending Hospital",
            city="Mumbai",
            state="Maharashtra",
            contact_email="pending@example.com",
            contact_phone="1234567890",
            status=Hospital.Status.PENDING,
        )
        self.approved = Hospital.objects.create(
            name="Demo Approved Hospital",
            city="Pune",
            state="Maharashtra",
            contact_email="approved@example.com",
            contact_phone="1234567890",
            status=Hospital.Status.APPROVED,
        )

    def test_active_membership(self):
        membership = HospitalAdminMembership.objects.create(
            user=self.user,
            hospital=self.pending,
            status=HospitalAdminMembership.Status.ACTIVE,
        )
        self.assertEqual(membership.status, "active")

    def test_revoked_membership_is_not_authorized(self):
        membership = HospitalAdminMembership.objects.create(
            user=self.user,
            hospital=self.pending,
            status=HospitalAdminMembership.Status.ACTIVE,
        )
        membership.status = HospitalAdminMembership.Status.REVOKED
        membership.save()
        self.assertFalse(
            HospitalAdminMembership.objects.filter(
                user=self.user,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).exists()
        )

    def test_cross_hospital_membership_is_distinct(self):
        HospitalAdminMembership.objects.create(user=self.user, hospital=self.pending)
        self.assertFalse(
            HospitalAdminMembership.objects.filter(
                user=self.user,
                hospital=self.approved,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).exists()
        )

    def test_only_one_active_membership_per_user_and_hospital(self):
        HospitalAdminMembership.objects.create(user=self.user, hospital=self.pending)
        with self.assertRaises(IntegrityError), transaction.atomic():
            HospitalAdminMembership.objects.create(user=self.user, hospital=self.pending)

    def test_revoked_membership_history_can_be_retained(self):
        HospitalAdminMembership.objects.create(
            user=self.user,
            hospital=self.pending,
            status=HospitalAdminMembership.Status.REVOKED,
        )
        HospitalAdminMembership.objects.create(
            user=self.user,
            hospital=self.pending,
            status=HospitalAdminMembership.Status.REVOKED,
        )
        self.assertEqual(
            HospitalAdminMembership.objects.filter(
                user=self.user,
                hospital=self.pending,
            ).count(),
            2,
        )


class AuthenticationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            email="login@example.com",
            password="Strong-pass-123",
            full_name="Login User",
        )
        grant_role(self.user, "patient")

    def test_activation_confirm_sets_password_and_prevents_reuse(self):
        pending = User.objects.create_user(
            email="activation@example.com",
            password=None,
            full_name="Pending Doctor",
            is_active=False,
            activation_required=True,
        )
        grant_role(pending, "doctor", self_registration=True)
        DoctorProfile.objects.create(
            user=pending,
            display_name="Pending Doctor",
            qualifications="MBBS, MD",
            specialization="Cardiology",
            experience_years=5,
            registration_number="ACTIVATION-TEST-1",
            professional_category=DoctorProfile.ProfessionalCategory.MODERN_MEDICINE,
            issuing_council="State Medical Council",
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
        )
        raw_token = issue_account_activation(pending, AccountActivationToken.Purpose.DOCTOR)

        before_activation = self.client.post(
            "/api/v1/auth/token/",
            {"email": "activation@example.com", "password": "Unused-pass-123"},
            format="json",
        )
        self.assertEqual(before_activation.status_code, 400)

        activated = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Activated-pass-123",
                "confirm_password": "Activated-pass-123",
            },
            format="json",
        )
        self.assertEqual(activated.status_code, 200, activated.data)
        pending.refresh_from_db()
        self.assertTrue(pending.is_active)
        self.assertFalse(pending.activation_required)
        self.assertTrue(pending.check_password("Activated-pass-123"))
        self.assertIsNotNone(pending.email_verified_at)

        reused = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Another-pass-123",
                "confirm_password": "Another-pass-123",
            },
            format="json",
        )
        self.assertEqual(reused.status_code, 400)

    def test_activation_rejects_expired_revoked_and_invalid_tokens(self):
        pending = User.objects.create_user(
            email="activation-states@example.com",
            password=None,
            full_name="Pending Account",
            is_active=False,
            activation_required=True,
        )
        grant_role(pending, "doctor", self_registration=True)
        DoctorProfile.objects.create(
            user=pending,
            display_name="Pending Account",
            qualifications="MBBS, MD",
            specialization="Cardiology",
            experience_years=5,
            registration_number="ACTIVATION-TEST-2",
            professional_category=DoctorProfile.ProfessionalCategory.MODERN_MEDICINE,
            issuing_council="State Medical Council",
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
        )
        raw_token = issue_account_activation(pending, AccountActivationToken.Purpose.DOCTOR)
        activation = AccountActivationToken.objects.get(user=pending)

        activation.expires_at = timezone.now() - timedelta(minutes=1)
        activation.save(update_fields=["expires_at"])
        expired = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Activated-pass-123",
                "confirm_password": "Activated-pass-123",
            },
            format="json",
        )
        self.assertEqual(expired.status_code, 400)

        activation.expires_at = timezone.now() + timedelta(hours=1)
        activation.revoked_at = timezone.now()
        activation.save(update_fields=["expires_at", "revoked_at"])
        revoked = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Activated-pass-123",
                "confirm_password": "Activated-pass-123",
            },
            format="json",
        )
        self.assertEqual(revoked.status_code, 400)

        invalid = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": "invalid-token",
                "new_password": "Activated-pass-123",
                "confirm_password": "Activated-pass-123",
            },
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)

    def test_duplicate_registration(self):
        response = self.client.post(
            "/api/v1/auth/register/patient/",
            {"full_name": "Login User", "email": "LOGIN@example.com", "password": "Strong-pass-123"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_successful_registration(self):
        response = self.client.post(
            "/api/v1/auth/register/patient/",
            {"full_name": "New Patient", "email": "new@example.com", "password": "Strong-pass-123"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertIn("patient", response.data["user"]["roles"])

    def test_registration_rejects_malformed_phone(self):
        response = self.client.post(
            "/api/v1/auth/register/patient/",
            {
                "full_name": "Invalid Phone",
                "email": "invalid-phone@example.com",
                "password": "Strong-pass-123",
                "phone": "---------",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(email="invalid-phone@example.com").exists())

    def test_registration_rolls_back_if_role_creation_fails(self):
        with patch("apps.accounts.views.grant_role", side_effect=IntegrityError("role uniqueness")):
            response = self.client.post(
                "/api/v1/auth/register/patient/",
                {
                    "full_name": "Atomic Registration",
                    "email": "atomic-registration@example.com",
                    "password": "Strong-pass-123",
                },
                format="json",
            )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(email="atomic-registration@example.com").exists())

    def test_successful_login_and_me(self):
        response = self.client.post(
            "/api/v1/auth/token/",
            {"email": "login@example.com", "password": "Strong-pass-123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        access = response.data["access"]
        me = self.client.get("/api/v1/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["email"], "login@example.com")

    def test_platform_admin_login_returns_role_and_allows_platform_api_access(self):
        admin = User.objects.create_user(
            email="platform-login@example.com",
            password="Strong-admin-pass-123",
            full_name="Platform Login",
        )
        bootstrap_platform_admin(admin)

        response = self.client.post(
            "/api/v1/auth/token/",
            {"email": admin.email, "password": "Strong-admin-pass-123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("platform_admin", response.data["user"]["roles"])

        applications = self.client.get(
            "/api/v1/platform/hospitals/applications/",
            HTTP_AUTHORIZATION=f"Bearer {response.data['access']}",
        )
        self.assertEqual(applications.status_code, 200)

    def test_incorrect_password(self):
        response = self.client.post(
            "/api/v1/auth/token/",
            {"email": "login@example.com", "password": "wrong-password"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_refresh_and_logout(self):
        refresh = RefreshToken.for_user(self.user)
        refresh_response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": str(refresh)},
            format="json",
        )
        self.assertEqual(refresh_response.status_code, 200)
        access = refresh_response.data["access"]
        logout = self.client.post(
            "/api/v1/auth/logout/",
            {"refresh": str(refresh)},
            HTTP_AUTHORIZATION=f"Bearer {access}",
            format="json",
        )
        self.assertEqual(logout.status_code, 200, logout.data)

    def test_protected_endpoint_without_authentication(self):
        response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(response.status_code, 401)

    def test_password_reset_request_for_registered_and_unregistered_email_is_generic(self):
        registered = self.client.post(
            "/api/v1/auth/password-reset/request/",
            {"email": "LOGIN@example.com"},
            format="json",
        )
        unregistered = self.client.post(
            "/api/v1/auth/password-reset/request/",
            {"email": "missing-reset@example.com"},
            format="json",
        )
        self.assertEqual(registered.status_code, 200)
        self.assertEqual(unregistered.status_code, 200)
        self.assertEqual(registered.data["message"], unregistered.data["message"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("HealthNav password reset request", mail.outbox[0].subject)

    def test_password_reset_request_rejects_invalid_email(self):
        response = self.client.post(
            "/api/v1/auth/password-reset/request/",
            {"email": "not-an-email"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_password_reset_success_changes_password_and_reuses_token_fail(self):
        self.client.post(
            "/api/v1/auth/password-reset/request/",
            {"email": "login@example.com"},
            format="json",
        )
        reset_token = PasswordResetToken.objects.get(user=self.user)
        raw_match = re.search(r"/password-reset/confirm/([^\s]+)", mail.outbox[0].body)
        self.assertIsNotNone(raw_match)
        raw_token = raw_match.group(1)
        self.assertEqual(reset_token.token_hash, hashlib.sha256(raw_token.encode()).hexdigest())

        response = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {
                "token": raw_token,
                "new_password": "NewStrong-pass-123",
                "confirm_password": "NewStrong-pass-123",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NewStrong-pass-123"))

        reused = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {
                "token": raw_token,
                "new_password": "AnotherStrong-pass-123",
                "confirm_password": "AnotherStrong-pass-123",
            },
            format="json",
        )
        self.assertEqual(reused.status_code, 400)

    def test_password_reset_rejects_mismatch_and_weak_password(self):
        mismatch = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {
                "token": "invalid",
                "new_password": "Strong-pass-123",
                "confirm_password": "Different-pass-123",
            },
            format="json",
        )
        self.assertEqual(mismatch.status_code, 400)

        weak = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {
                "token": "invalid",
                "new_password": "password",
                "confirm_password": "password",
            },
            format="json",
        )
        self.assertEqual(weak.status_code, 400)

    def test_password_reset_rejects_expired_and_invalid_tokens(self):
        self.client.post(
            "/api/v1/auth/password-reset/request/",
            {"email": "login@example.com"},
            format="json",
        )
        reset_token = PasswordResetToken.objects.get(user=self.user)
        raw_match = re.search(r"/password-reset/confirm/([^\s]+)", mail.outbox[0].body)
        raw_token = raw_match.group(1)
        reset_token.expires_at = timezone.now() - timedelta(minutes=1)
        reset_token.save(update_fields=["expires_at"])

        expired = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {
                "token": raw_token,
                "new_password": "NewStrong-pass-123",
                "confirm_password": "NewStrong-pass-123",
            },
            format="json",
        )
        self.assertEqual(expired.status_code, 400)

        invalid = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {
                "token": "not-a-real-token",
                "new_password": "NewStrong-pass-123",
                "confirm_password": "NewStrong-pass-123",
            },
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)

    def test_password_reset_invalidates_existing_refresh_token(self):
        refresh = RefreshToken.for_user(self.user)
        self.client.post(
            "/api/v1/auth/password-reset/request/",
            {"email": "login@example.com"},
            format="json",
        )
        raw_match = re.search(r"/password-reset/confirm/([^\s]+)", mail.outbox[0].body)
        response = self.client.post(
            "/api/v1/auth/password-reset/confirm/",
            {
                "token": raw_match.group(1),
                "new_password": "NewStrong-pass-123",
                "confirm_password": "NewStrong-pass-123",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        refreshed = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": str(refresh)},
            format="json",
        )
        self.assertEqual(refreshed.status_code, 401)


class ApiInfrastructureTests(TestCase):
    def test_health_check(self):
        response = APIClient().get("/api/v1/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "healthy")
