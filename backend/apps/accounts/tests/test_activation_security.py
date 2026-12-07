import hashlib
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from unittest import skipUnless

from django.db import close_old_connections, connection
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.activation import issue_account_activation
from apps.accounts.models import AccountActivationToken, User
from apps.accounts.roles import grant_role
from apps.doctors.models import DoctorProfile
from apps.hospitals.models import Hospital, HospitalAdminMembership


class ActivationPurposeOwnershipTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def make_doctor(self, email):
        user = User.objects.create_user(
            email=email,
            password="Unused-pass-123",
            full_name="Activation Doctor",
            is_active=False,
            activation_required=True,
        )
        grant_role(user, "doctor", self_registration=True)
        DoctorProfile.objects.create(
            user=user,
            display_name="Activation Doctor",
            qualifications="MBBS, MD",
            specialization="Cardiology",
            experience_years=5,
            registration_number=f"ACT-{user.pk}",
            professional_category=DoctorProfile.ProfessionalCategory.MODERN_MEDICINE,
            issuing_council="State Medical Council",
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
        )
        return user

    def make_hospital_admin(self, email, hospital=None):
        user = User.objects.create_user(
            email=email,
            password="Unused-pass-123",
            full_name="Activation Hospital Admin",
            is_active=False,
            activation_required=True,
        )
        hospital = hospital or Hospital.objects.create(
            name=f"Activation Hospital {user.pk}",
            city="Pune",
            state="Maharashtra",
            contact_email=f"contact-{user.pk}@example.com",
            contact_phone="1234567890",
            status=Hospital.Status.APPROVED,
        )
        membership = HospitalAdminMembership.objects.create(user=user, hospital=hospital)
        return user, hospital, membership

    def raw_token(self, user, purpose, hospital=None, membership=None):
        raw = f"activation-security-token-{user.pk}-{purpose}-{AccountActivationToken.objects.count()}"
        token = AccountActivationToken.objects.create(
            user=user,
            purpose=purpose,
            hospital=hospital,
            hospital_membership=membership,
            token_hash=hashlib.sha256(raw.encode()).hexdigest(),
            expires_at=timezone.now() + timedelta(hours=1),
        )
        return raw, token

    def confirm(self, token):
        return self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": token,
                "new_password": "Activated-pass-123",
                "confirm_password": "Activated-pass-123",
            },
            format="json",
        )

    def test_doctor_purpose_token_cannot_activate_a_hospital_administrator(self):
        admin, _, _ = self.make_hospital_admin("purpose-hospital-admin@example.com")
        raw, _ = self.raw_token(admin, AccountActivationToken.Purpose.DOCTOR)

        response = self.confirm(raw)

        self.assertEqual(response.status_code, 400)
        admin.refresh_from_db()
        self.assertFalse(admin.is_active)
        self.assertTrue(admin.activation_required)

    def test_hospital_purpose_token_cannot_activate_a_doctor(self):
        doctor = self.make_doctor("purpose-doctor@example.com")
        hospital = Hospital.objects.create(
            name="Unrelated Approved Hospital",
            city="Pune",
            state="Maharashtra",
            contact_email="unrelated-contact@example.com",
            contact_phone="1234567890",
            status=Hospital.Status.APPROVED,
        )
        raw, _ = self.raw_token(doctor, AccountActivationToken.Purpose.HOSPITAL, hospital)

        response = self.confirm(raw)

        self.assertEqual(response.status_code, 400)
        doctor.refresh_from_db()
        self.assertFalse(doctor.is_active)

    def test_hospital_token_rejects_wrong_membership_and_wrong_administrator(self):
        intended, hospital, intended_membership = self.make_hospital_admin(
            "intended-admin@example.com"
        )
        other_admin, _, other_membership = self.make_hospital_admin(
            "other-admin@example.com"
        )
        wrong_hospital = Hospital.objects.create(
            name="Different Approved Hospital",
            city="Mumbai",
            state="Maharashtra",
            contact_email="different-contact@example.com",
            contact_phone="1234567890",
            status=Hospital.Status.APPROVED,
        )
        wrong_hospital_token, _ = self.raw_token(
            intended,
            AccountActivationToken.Purpose.HOSPITAL,
            wrong_hospital,
            intended_membership,
        )
        self.assertEqual(self.confirm(wrong_hospital_token).status_code, 400)

        wrong_admin_token, token_row = self.raw_token(
            intended,
            AccountActivationToken.Purpose.HOSPITAL,
            hospital,
            other_membership,
        )
        self.assertEqual(self.confirm(wrong_admin_token).status_code, 400)
        intended.refresh_from_db()
        other_admin.refresh_from_db()
        self.assertFalse(intended.is_active)
        self.assertFalse(other_admin.is_active)

        token_row.hospital_membership = intended_membership
        token_row.user = other_admin
        token_row.save(update_fields=["hospital_membership", "user"])
        self.assertEqual(self.confirm(wrong_admin_token).status_code, 400)
        intended.refresh_from_db()
        other_admin.refresh_from_db()
        self.assertFalse(intended.is_active)
        self.assertFalse(other_admin.is_active)

    def test_hospital_activation_requires_approved_hospital_and_active_membership(self):
        admin, hospital, membership = self.make_hospital_admin("membership-admin@example.com")
        hospital.status = Hospital.Status.PENDING
        hospital.save(update_fields=["status"])
        raw, _ = self.raw_token(
            admin,
            AccountActivationToken.Purpose.HOSPITAL,
            hospital,
            membership,
        )

        self.assertEqual(self.confirm(raw).status_code, 400)

        hospital.status = Hospital.Status.APPROVED
        hospital.save(update_fields=["status"])
        membership.status = HospitalAdminMembership.Status.REVOKED
        membership.save(update_fields=["status"])
        self.assertEqual(self.confirm(raw).status_code, 400)

    def test_expired_hospital_activation_token_is_rejected(self):
        admin, hospital, membership = self.make_hospital_admin("expired-admin@example.com")
        raw, token = self.raw_token(
            admin,
            AccountActivationToken.Purpose.HOSPITAL,
            hospital,
            membership,
        )
        token.expires_at = timezone.now() - timedelta(seconds=1)
        token.save(update_fields=["expires_at"])

        self.assertEqual(self.confirm(raw).status_code, 400)


@skipUnless(
    connection.vendor == "postgresql",
    "SQLite does not provide reliable row-level locking for concurrent token consumption.",
)
class ActivationTokenConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def test_concurrent_confirmation_consumes_token_once(self):
        user = User.objects.create_user(
            email="concurrent-doctor@example.com",
            password="Unused-pass-123",
            full_name="Concurrent Doctor",
            is_active=False,
            activation_required=True,
        )
        grant_role(user, "doctor", self_registration=True)
        DoctorProfile.objects.create(
            user=user,
            display_name="Concurrent Doctor",
            qualifications="MBBS, MD",
            specialization="Cardiology",
            experience_years=5,
            registration_number="ACT-CONCURRENT",
            professional_category=DoctorProfile.ProfessionalCategory.MODERN_MEDICINE,
            issuing_council="State Medical Council",
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
        )
        raw = issue_account_activation(user, AccountActivationToken.Purpose.DOCTOR)
        barrier = threading.Barrier(2)

        def confirm():
            close_old_connections()
            client = APIClient()
            barrier.wait(timeout=10)
            response = client.post(
                "/api/v1/auth/activate/confirm/",
                {
                    "token": raw,
                    "new_password": "Activated-pass-123",
                    "confirm_password": "Activated-pass-123",
                },
                format="json",
            )
            close_old_connections()
            return response.status_code

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(lambda _: confirm(), range(2)))

        self.assertCountEqual(results, [200, 400])
        user.refresh_from_db()
        self.assertTrue(user.is_active)
        self.assertFalse(user.activation_required)
