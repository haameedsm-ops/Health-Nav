from datetime import timedelta
import hashlib
import re
from unittest.mock import MagicMock, patch

from django.db import IntegrityError
from django.core import mail
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import AccountActivationToken, User
from apps.accounts.roles import grant_role
from apps.hospitals.models import Department, Hospital, HospitalAdminMembership
from apps.doctors.models import (
    DoctorAffiliationEvent,
    DoctorHospitalAffiliation,
    DoctorHospitalInvitation,
    DoctorListingClaim,
    DoctorListingClaimEvent,
    DoctorProfile,
    DoctorVerificationEvent,
    HospitalDoctorListing,
    HospitalDoctorListingAudit,
)
from apps.doctors.serializers import PublicDoctorSerializer


class DoctorApiTests(TestCase):
    registration_payload = {
        "full_name": "Aarav Kulkarni",
        "email": "aarav@example.com",
        "phone": "+91 98765 43210",
    }

    def setUp(self):
        self.client = APIClient()
        self.superuser = User.objects.create_superuser(
            email="doctor-root@example.com",
            password="Strong-pass-123",
            full_name="Doctor Root",
        )
        grant_role(self.superuser, "platform_admin", granted_by=self.superuser)
        self.hospital_admin = User.objects.create_user(
            email="doctor-hospital-admin@example.com",
            password="Strong-pass-123",
            full_name="Hospital Admin",
        )
        self.other_hospital_admin = User.objects.create_user(
            email="other-doctor-admin@example.com",
            password="Strong-pass-123",
            full_name="Other Hospital Admin",
        )
        self.hospital = self.create_hospital(
            "Doctor Test Hospital",
            "doctor-hospital@example.com",
            Hospital.Status.APPROVED,
        )
        self.other_hospital = self.create_hospital(
            "Other Doctor Hospital",
            "other-doctor-hospital@example.com",
            Hospital.Status.APPROVED,
        )
        self.pending_hospital = self.create_hospital(
            "Pending Doctor Hospital",
            "pending-doctor-hospital@example.com",
            Hospital.Status.PENDING,
        )
        HospitalAdminMembership.objects.create(user=self.hospital_admin, hospital=self.hospital)
        HospitalAdminMembership.objects.create(user=self.other_hospital_admin, hospital=self.other_hospital)
        self.department = Department.objects.create(hospital=self.hospital, name="Cardiology")
        self.other_department = Department.objects.create(
            hospital=self.other_hospital,
            name="Other Cardiology",
        )
        self.doctor = self.create_doctor("doctor@example.com", status=DoctorProfile.VerificationStatus.PENDING)
        self.verified_doctor = self.create_doctor(
            "verified-doctor@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )

    def create_hospital(self, name, email, status):
        return Hospital.objects.create(
            name=name,
            hospital_type="Private",
            address="10 Test Road",
            city="Pune",
            state="Maharashtra",
            postal_code="411001",
            contact_email=email,
            contact_phone="+91 90000 00000",
            status=status,
        )

    def create_doctor(self, email, status):
        user = User.objects.create_user(
            email=email,
            password="Strong-pass-123",
            full_name=email.split("@")[0].replace("-", " ").title(),
        )
        grant_role(user, "doctor", granted_by=self.superuser)
        return DoctorProfile.objects.create(
            user=user,
            display_name=user.full_name,
            qualifications="MBBS, MD",
            specialization="Cardiology",
            experience_years=8,
            registration_number=f"REG-{user.pk}",
            professional_category=DoctorProfile.ProfessionalCategory.MODERN_MEDICINE,
            issuing_council="State Medical Council",
            biography="A fictional test doctor.",
            languages=["English", "Hindi"],
            consultation_fee="800.00",
            verification_status=status,
            public_profile_visible=status == DoctorProfile.VerificationStatus.APPROVED,
        )

    def create_pending_activation_doctor(self, email, status):
        user = User.objects.create_user(
            email=email,
            password="Unused-pass-123",
            full_name="Activation Doctor",
            is_active=False,
            activation_required=True,
        )
        grant_role(user, "doctor", self_registration=True)
        return DoctorProfile.objects.create(
            user=user,
            display_name="Activation Doctor",
            qualifications="MBBS, MD",
            specialization="Cardiology",
            experience_years=5,
            registration_number=f"ACT-{user.pk}",
            professional_category=DoctorProfile.ProfessionalCategory.MODERN_MEDICINE,
            issuing_council="State Medical Council",
            verification_status=status,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def submit_affiliation(self, doctor, hospital=None, department=None, designation="Consultant"):
        self.authenticate(doctor.user)
        payload = {"hospital": (hospital or self.hospital).pk, "designation": designation}
        if department:
            payload["department"] = department.pk
        return self.client.post("/api/v1/doctors/affiliations/", payload, format="json")

    def test_doctor_registration_creates_unsubmitted_profile_and_only_doctor_role(self):
        response = self.client.post(
            "/api/v1/auth/register/doctor/",
            self.registration_payload,
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        user = User.objects.get(email="aarav@example.com")
        profile = DoctorProfile.objects.get(user=user)
        self.assertEqual(profile.verification_status, DoctorProfile.VerificationStatus.NOT_SUBMITTED)
        self.assertEqual(profile.display_name, "Aarav Kulkarni")
        self.assertEqual(list(user.role_grants.filter(revoked_at__isnull=True).values_list("role", flat=True)), ["doctor"])
        self.assertFalse(user.is_superuser)
        self.assertEqual(
            DoctorVerificationEvent.objects.filter(
                doctor=profile,
                new_status=DoctorProfile.VerificationStatus.NOT_SUBMITTED,
            ).count(),
            1,
        )
        self.assertTrue(user.activation_required)
        self.assertFalse(user.is_active)
        self.assertFalse(user.has_usable_password())
        self.assertNotIn("access", response.data)

    def test_doctor_registration_duplicate_email_and_protected_fields(self):
        duplicate = self.client.post(
            "/api/v1/auth/register/doctor/",
            dict(self.registration_payload, email=self.doctor.user.email),
            format="json",
        )
        self.assertEqual(duplicate.status_code, 400)
        protected = self.client.post(
            "/api/v1/auth/register/doctor/",
            dict(self.registration_payload, verification_status="approved", role="platform_admin"),
            format="json",
        )
        self.assertEqual(protected.status_code, 400)
        invalid_phone = self.client.post(
            "/api/v1/auth/register/doctor/",
            dict(self.registration_payload, email="phone-check@example.com", phone="----------"),
            format="json",
        )
        self.assertEqual(invalid_phone.status_code, 400)
        self.assertEqual(User.objects.filter(email="aarav@example.com").count(), 0)

    def test_doctor_profile_permissions_validation_and_protected_status(self):
        me_url = "/api/v1/doctors/me/"
        self.assertEqual(self.client.get(me_url).status_code, 401)
        self.authenticate(self.hospital_admin)
        self.assertEqual(self.client.get(me_url).status_code, 403)
        self.authenticate(self.doctor.user)
        invalid = self.client.patch(me_url, {"experience_years": 101}, format="json")
        self.assertEqual(invalid.status_code, 400)
        invalid_fee = self.client.patch(me_url, {"consultation_fee": "-1.00"}, format="json")
        self.assertEqual(invalid_fee.status_code, 400)
        protected = self.client.patch(me_url, {"verification_status": "approved"}, format="json")
        self.assertEqual(protected.status_code, 400)
        update = self.client.patch(
            me_url,
            {"biography": "Updated  fictional bio", "languages": ["English", "Tamil"]},
            format="json",
        )
        self.assertEqual(update.status_code, 200, update.data)
        self.assertEqual(update.data["biography"], "Updated fictional bio")
        status_response = self.client.get("/api/v1/doctors/me/status/")
        self.assertEqual(status_response.status_code, 200)
        self.assertEqual(status_response.data["verification_status"], "pending")

    def test_doctor_affiliation_list_is_private_and_returns_rejection_reason(self):
        own = DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.REJECTED,
            rejection_reason="Please provide an updated registration document.",
            reviewed_by=self.hospital_admin,
        )
        other = DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.other_hospital,
            status=DoctorHospitalAffiliation.Status.PENDING,
        )

        self.authenticate(self.doctor.user)
        response = self.client.get("/api/v1/doctors/affiliations/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], own.pk)
        self.assertEqual(
            response.data["results"][0]["rejection_reason"],
            "Please provide an updated registration document.",
        )
        self.assertEqual(
            self.client.get(f"/api/v1/doctors/affiliations/{other.pk}/").status_code,
            404,
        )

    def test_doctor_profile_updates_are_reflected_in_public_profile_when_eligible(self):
        affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            designation="Consultant",
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        self.authenticate(self.verified_doctor.user)
        update = self.client.patch(
            "/api/v1/doctors/me/",
            {
                "biography": "Updated public profile biography.",
                "languages": ["English", "Marathi"],
            },
            format="json",
        )
        self.assertEqual(update.status_code, 200, update.data)

        public = self.client.get(f"/api/v1/public/doctors/{self.verified_doctor.pk}/")
        self.assertEqual(public.status_code, 200)
        self.assertTrue(public.data["credential_verified"])
        self.assertEqual(public.data["display_name"], self.verified_doctor.display_name)
        self.assertEqual(public.data["qualifications"], self.verified_doctor.qualifications)
        self.assertEqual(public.data["biography"], "Updated public profile biography.")
        self.assertEqual(public.data["languages"], ["English", "Marathi"])
        self.assertEqual(public.data["affiliations"][0]["hospital_id"], affiliation.hospital_id)
        self.assertNotIn("email", public.data)
        self.assertNotIn("registration_number", public.data)

        updated_credentials = self.client.post(
            "/api/v1/doctors/me/verification/",
            {
                "professional_category": "modern_medicine",
                "display_name": self.verified_doctor.display_name,
                "qualifications": "MBBS, DM",
                "specialization": "Interventional Cardiology",
                "registration_number": self.verified_doctor.registration_number,
                "issuing_council": self.verified_doctor.issuing_council,
            },
            format="json",
        )
        self.assertEqual(updated_credentials.status_code, 200, updated_credentials.data)
        self.assertEqual(updated_credentials.data["verification_status"], "resubmitted")
        self.assertEqual(
            self.client.get(f"/api/v1/public/doctors/{self.verified_doctor.pk}/").status_code,
            404,
        )
        affiliation.refresh_from_db()
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.APPROVED)

    def test_affiliation_request_duplicate_cancel_and_department_validation(self):
        self.authenticate(self.doctor.user)
        invalid_department = self.client.post(
            "/api/v1/doctors/affiliations/",
            {"hospital": self.hospital.pk, "department": self.other_department.pk},
            format="json",
        )
        self.assertEqual(invalid_department.status_code, 400)
        pending_hospital = self.client.post(
            "/api/v1/doctors/affiliations/",
            {"hospital": self.pending_hospital.pk},
            format="json",
        )
        self.assertEqual(pending_hospital.status_code, 400)
        response = self.submit_affiliation(self.doctor, department=self.department)
        self.assertEqual(response.status_code, 201, response.data)
        affiliation_id = response.data["id"]
        duplicate = self.submit_affiliation(self.doctor, department=self.department)
        self.assertEqual(duplicate.status_code, 409, duplicate.data)
        self.assertEqual(
            self.client.get("/api/v1/doctors/affiliations/").data["count"],
            1,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/doctors/affiliations/{affiliation_id}/").status_code,
            200,
        )
        cancelled = self.client.post(f"/api/v1/doctors/affiliations/{affiliation_id}/cancel/", {}, format="json")
        self.assertEqual(cancelled.status_code, 200)
        affiliation = DoctorHospitalAffiliation.objects.get(pk=affiliation_id)
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.REVOKED)
        self.assertFalse(affiliation.is_active)
        self.assertEqual(
            DoctorAffiliationEvent.objects.filter(affiliation=affiliation).count(),
            2,
        )
        renewed = self.submit_affiliation(self.doctor, department=self.department)
        self.assertEqual(renewed.status_code, 201, renewed.data)

    def test_hospital_admin_approval_rejection_and_tenant_isolation(self):
        request = self.submit_affiliation(self.doctor, department=self.department)
        affiliation_id = request.data["id"]
        self.authenticate(self.other_hospital_admin)
        wrong_tenant = self.client.get(
            f"/api/v1/hospitals/{self.other_hospital.pk}/doctor-requests/{affiliation_id}/"
        )
        self.assertEqual(wrong_tenant.status_code, 404)
        self.authenticate(self.hospital_admin)
        approved = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{affiliation_id}/approve/",
            {},
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.data)
        affiliation = DoctorHospitalAffiliation.objects.get(pk=affiliation_id)
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.APPROVED)
        self.assertEqual(affiliation.reviewed_by, self.hospital_admin)
        invalid_repeat = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{affiliation_id}/approve/",
            {},
            format="json",
        )
        self.assertEqual(invalid_repeat.status_code, 409)

        rejected_request = self.submit_affiliation(self.verified_doctor, hospital=self.other_hospital)
        rejected_id = rejected_request.data["id"]
        self.authenticate(self.other_hospital_admin)
        missing_reason = self.client.post(
            f"/api/v1/hospitals/{self.other_hospital.pk}/doctor-requests/{rejected_id}/reject/",
            {"reason": "   "},
            format="json",
        )
        self.assertEqual(missing_reason.status_code, 400)
        rejected = self.client.post(
            f"/api/v1/hospitals/{self.other_hospital.pk}/doctor-requests/{rejected_id}/reject/",
            {"reason": "Schedule does not match current staffing."},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200, rejected.data)
        self.assertEqual(rejected.data["rejection_reason"], "Schedule does not match current staffing.")
        history = self.client.get(f"/api/v1/hospitals/{self.other_hospital.pk}/doctor-requests/")
        self.assertEqual(history.status_code, 200)
        self.assertEqual(history.data["count"], 1)

    def test_hospital_admin_cannot_review_own_affiliation(self):
        HospitalAdminMembership.objects.create(user=self.doctor.user, hospital=self.hospital)
        request = self.submit_affiliation(self.doctor, department=self.department)
        self.authenticate(self.doctor.user)
        response = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{request.data['id']}/approve/",
            {},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_platform_doctor_verification_and_audit(self):
        non_admin = self.doctor.user
        self.authenticate(non_admin)
        self.assertEqual(self.client.get("/api/v1/platform/doctors/registrations/").status_code, 403)
        self.authenticate(self.superuser)
        pending = self.client.get("/api/v1/platform/doctors/registrations/?status=pending")
        self.assertEqual(pending.status_code, 200)
        self.assertGreaterEqual(pending.data["count"], 1)
        approved = self.client.post(
            f"/api/v1/platform/doctors/registrations/{self.doctor.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.data)
        self.doctor.refresh_from_db()
        self.assertEqual(self.doctor.verification_status, DoctorProfile.VerificationStatus.APPROVED)
        self.assertEqual(self.doctor.reviewed_by, self.superuser)
        self.assertEqual(self.doctor.verification_events.count(), 1)
        invalid_transition = self.client.post(
            f"/api/v1/platform/doctors/registrations/{self.doctor.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(invalid_transition.status_code, 409)
        rejected_doctor = self.create_doctor(
            "rejected-doctor@example.com",
            status=DoctorProfile.VerificationStatus.PENDING,
        )
        rejected = self.client.post(
            f"/api/v1/platform/doctors/registrations/{rejected_doctor.pk}/reject/",
            {"reason": "License details need additional review."},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200, rejected.data)
        self.assertEqual(rejected.data["rejection_reason"], "License details need additional review.")

    def test_doctor_approval_sends_activation_to_the_doctor_account_and_activates_only_it(self):
        doctor = self.create_pending_activation_doctor(
            "activation-doctor@example.com",
            DoctorProfile.VerificationStatus.PENDING,
        )
        other_user = self.doctor.user
        self.authenticate(self.superuser)
        with self.captureOnCommitCallbacks(execute=True):
            approved = self.client.post(
                f"/api/v1/platform/doctors/registrations/{doctor.pk}/approve/",
                {},
                format="json",
            )
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertNotIn("token", approved.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [doctor.user.email])
        repeated_approval = self.client.post(
            f"/api/v1/platform/doctors/registrations/{doctor.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(repeated_approval.status_code, 409)
        self.assertEqual(len(mail.outbox), 1)
        raw_token = re.search(r"/activate-account/([^\s]+)", mail.outbox[0].body).group(1)
        activation = AccountActivationToken.objects.get(user=doctor.user)
        self.assertEqual(
            activation.token_hash,
            hashlib.sha256(raw_token.encode()).hexdigest(),
        )
        confirmation = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Activated-doctor-123",
                "confirm_password": "Activated-doctor-123",
            },
            format="json",
        )
        self.assertEqual(confirmation.status_code, 200, confirmation.data)
        doctor.user.refresh_from_db()
        other_user.refresh_from_db()
        self.assertTrue(doctor.user.is_active)
        self.assertFalse(doctor.user.activation_required)
        self.assertTrue(other_user.is_active)

    def test_doctor_activation_resend_replaces_token_and_enforces_cooldown(self):
        doctor = self.create_pending_activation_doctor(
            "resend-doctor@example.com",
            DoctorProfile.VerificationStatus.PENDING,
        )
        self.authenticate(self.superuser)
        with self.captureOnCommitCallbacks(execute=True):
            approved = self.client.post(
                f"/api/v1/platform/doctors/registrations/{doctor.pk}/approve/",
                {},
                format="json",
            )
        self.assertEqual(approved.status_code, 200, approved.data)
        first_token = AccountActivationToken.objects.get(user=doctor.user, revoked_at__isnull=True)
        first_raw_token = re.search(r"/activate-account/([^\s]+)", mail.outbox[0].body).group(1)
        resend_url = (
            f"/api/v1/platform/doctors/registrations/{doctor.pk}/activation/resend/"
        )
        self.assertEqual(self.client.post(resend_url, {}, format="json").status_code, 429)
        self.assertEqual(len(mail.outbox), 1)

        first_token.created_at = timezone.now() - timedelta(seconds=301)
        first_token.save(update_fields=["created_at"])
        with self.captureOnCommitCallbacks(execute=True):
            resent = self.client.post(resend_url, {}, format="json")
        self.assertEqual(resent.status_code, 200, resent.data)
        self.assertNotIn("token", resent.data)
        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(mail.outbox[1].to, [doctor.user.email])
        first_token.refresh_from_db()
        self.assertIsNotNone(first_token.revoked_at)
        second_raw_token = re.search(r"/activate-account/([^\s]+)", mail.outbox[1].body).group(1)
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/activate/confirm/",
                {
                    "token": first_raw_token,
                    "new_password": "Activated-doctor-123",
                    "confirm_password": "Activated-doctor-123",
                },
                format="json",
            ).status_code,
            400,
        )
        activated = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": second_raw_token,
                "new_password": "Activated-doctor-123",
                "confirm_password": "Activated-doctor-123",
            },
            format="json",
        )
        self.assertEqual(activated.status_code, 200, activated.data)

    def test_only_platform_admin_can_resend_doctor_activation(self):
        doctor = self.create_pending_activation_doctor(
            "resend-authorization-doctor@example.com",
            DoctorProfile.VerificationStatus.APPROVED,
        )
        patient = User.objects.create_user(
            email="resend-patient@example.com",
            password="Test-pass-123",
            full_name="Resend Patient",
        )
        grant_role(patient, "patient")
        hospital_admin = User.objects.create_user(
            email="resend-hospital-admin@example.com",
            password="Test-pass-123",
            full_name="Resend Hospital Admin",
        )
        HospitalAdminMembership.objects.create(
            user=hospital_admin,
            hospital=self.hospital,
        )
        endpoint = (
            f"/api/v1/platform/doctors/registrations/{doctor.pk}/activation/resend/"
        )

        for user, expected_status in (
            (None, 401),
            (patient, 403),
            (hospital_admin, 403),
            (self.doctor.user, 403),
        ):
            self.client.force_authenticate(user=user)
            response = self.client.post(endpoint, {}, format="json")
            self.assertEqual(response.status_code, expected_status)
        self.assertEqual(len(mail.outbox), 0)

        self.authenticate(self.superuser)
        with self.captureOnCommitCallbacks(execute=True):
            resent = self.client.post(endpoint, {}, format="json")
        self.assertEqual(resent.status_code, 200, resent.data)
        self.assertEqual(mail.outbox[0].to, [doctor.user.email])

    def test_doctor_activation_resend_rejects_rejected_and_activated_accounts(self):
        rejected = self.create_pending_activation_doctor(
            "rejected-resend-doctor@example.com",
            DoctorProfile.VerificationStatus.REJECTED,
        )
        pending = self.create_pending_activation_doctor(
            "pending-resend-doctor@example.com",
            DoctorProfile.VerificationStatus.PENDING,
        )
        activated = self.create_pending_activation_doctor(
            "activated-resend-doctor@example.com",
            DoctorProfile.VerificationStatus.PENDING,
        )
        self.authenticate(self.superuser)
        with self.captureOnCommitCallbacks(execute=True):
            approval = self.client.post(
                f"/api/v1/platform/doctors/registrations/{activated.pk}/approve/",
                {},
                format="json",
            )
        self.assertEqual(approval.status_code, 200, approval.data)
        raw_token = re.search(
            r"/activate-account/([^\s]+)",
            mail.outbox[0].body,
        ).group(1)
        confirmation = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Activated-doctor-123",
                "confirm_password": "Activated-doctor-123",
            },
            format="json",
        )
        self.assertEqual(confirmation.status_code, 200, confirmation.data)
        mail.outbox.clear()

        for profile in (rejected, pending, activated):
            response = self.client.post(
                f"/api/v1/platform/doctors/registrations/{profile.pk}/activation/resend/",
                {},
                format="json",
            )
            self.assertEqual(response.status_code, 409)
        self.assertEqual(len(mail.outbox), 0)

    def test_activated_doctor_can_log_in_and_only_access_doctor_resources(self):
        doctor = self.create_pending_activation_doctor(
            "activation-login-doctor@example.com",
            DoctorProfile.VerificationStatus.PENDING,
        )
        self.authenticate(self.superuser)
        with self.captureOnCommitCallbacks(execute=True):
            approval = self.client.post(
                f"/api/v1/platform/doctors/registrations/{doctor.pk}/approve/",
                {},
                format="json",
            )
        self.assertEqual(approval.status_code, 200, approval.data)
        raw_token = re.search(
            r"/activate-account/([^\s]+)",
            mail.outbox[0].body,
        ).group(1)
        confirmation = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Activated-doctor-123",
                "confirm_password": "Activated-doctor-123",
            },
            format="json",
        )
        self.assertEqual(confirmation.status_code, 200, confirmation.data)

        login = self.client.post(
            "/api/v1/auth/token/",
            {
                "email": doctor.user.email,
                "password": "Activated-doctor-123",
            },
            format="json",
        )
        self.assertEqual(login.status_code, 200, login.data)
        self.client.force_authenticate(user=None)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {login.data['access']}"
        )
        self.assertEqual(self.client.get("/api/v1/doctors/me/").status_code, 200)
        self.assertEqual(
            self.client.get("/api/v1/platform/doctors/registrations/").status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{self.hospital.pk}/profile/").status_code,
            403,
        )

    def test_hospital_doctors_and_public_directory_require_verified_active_affiliations(self):
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            designation="Consultant",
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        hospital_doctors_url = f"/api/v1/hospitals/{self.hospital.pk}/doctors/"
        self.authenticate(self.hospital_admin)
        hospital_doctors = self.client.get(hospital_doctors_url)
        self.assertEqual(hospital_doctors.status_code, 200)
        self.assertEqual(hospital_doctors.data["count"], 1)
        self.assertEqual(hospital_doctors.data["results"][0]["id"], self.verified_doctor.pk)

        public = self.client.get("/api/v1/public/doctors/")
        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.data["count"], 1)
        doctor_data = public.data["results"][0]
        self.assertNotIn("email", doctor_data)
        self.assertNotIn("registration_number", doctor_data)
        self.assertNotIn("password", doctor_data)
        self.assertEqual(doctor_data["affiliations"][0]["hospital_id"], self.hospital.pk)
        self.assertEqual(
            self.client.get(f"/api/v1/public/doctors/{self.doctor.pk}/").status_code,
            404,
        )
        filtered = self.client.get(
            "/api/v1/public/doctors/",
            {"specialization": "cardio", "city": "Pune", "min_fee": "700", "ordering": "-fee"},
        )
        self.assertEqual(filtered.data["count"], 1)
        self.assertEqual(
            self.client.get(
                "/api/v1/public/doctors/",
                {"min_fee": "1000", "max_fee": "100"},
            ).status_code,
            400,
        )

    def test_public_doctor_visibility_and_affiliations_exclude_private_or_unapproved_records(self):
        self.verified_doctor.experience_years = 12
        self.verified_doctor.save(update_fields=["experience_years"])
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            designation="Consultant",
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.pending_hospital,
            designation="Pending hospital affiliation",
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.other_hospital,
            designation="Pending affiliation",
            status=DoctorHospitalAffiliation.Status.PENDING,
        )

        rejected = self.create_doctor(
            "rejected-public-doctor@example.com",
            status=DoctorProfile.VerificationStatus.REJECTED,
        )
        inactive_profile = self.create_doctor(
            "inactive-public-doctor@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        inactive_profile.is_active = False
        inactive_profile.save(update_fields=["is_active"])
        inactive_user_profile = self.create_doctor(
            "inactive-user-public-doctor@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        inactive_user_profile.user.is_active = False
        inactive_user_profile.user.save(update_fields=["is_active"])
        no_public_affiliation = self.create_doctor(
            "unaffiliated-public-doctor@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        activation_required = self.create_doctor(
            "activation-required-public-doctor@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        activation_required.user.activation_required = True
        activation_required.user.save(update_fields=["activation_required"])
        hidden_profile = self.create_doctor(
            "hidden-public-doctor@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        hidden_profile.public_profile_visible = False
        hidden_profile.save(update_fields=["public_profile_visible"])

        for doctor in (rejected, inactive_profile, inactive_user_profile):
            DoctorHospitalAffiliation.objects.create(
                doctor=doctor,
                hospital=self.hospital,
                department=self.department,
                status=DoctorHospitalAffiliation.Status.APPROVED,
            )
        DoctorHospitalAffiliation.objects.create(
            doctor=no_public_affiliation,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.REVOKED,
            is_active=False,
        )

        response = self.client.get("/api/v1/public/doctors/")
        self.assertEqual(response.status_code, 200)
        result_ids = [item["id"] for item in response.data["results"]]
        self.assertIn(self.verified_doctor.pk, result_ids)
        self.assertIn(no_public_affiliation.pk, result_ids)
        for excluded in (
            rejected,
            inactive_profile,
            inactive_user_profile,
            activation_required,
            hidden_profile,
        ):
            self.assertNotIn(excluded.pk, result_ids)

        independent = next(
            item for item in response.data["results"]
            if item["id"] == no_public_affiliation.pk
        )
        self.assertTrue(independent["credential_verified"])
        self.assertEqual(independent["affiliations"], [])

        affiliated = next(
            item for item in response.data["results"]
            if item["id"] == self.verified_doctor.pk
        )
        self.assertEqual(len(affiliated["affiliations"]), 1)
        self.assertEqual(affiliated["affiliations"][0]["hospital_id"], self.hospital.pk)
        self.assertEqual(
            set(affiliated["affiliations"][0]),
            {
                "hospital_id",
                "hospital_name",
                "city",
                "department_name",
                "designation",
                "status",
                "status_label",
            },
        )
        for doctor_data in response.data["results"]:
            for private_field in (
                "email",
                "registration_number",
                "verification_status",
                "reviewed_at",
                "reviewed_by",
                "rejection_reason",
                "password",
                "verification_documents",
            ):
                self.assertNotIn(private_field, doctor_data)

        for doctor in (self.doctor, rejected, inactive_profile, inactive_user_profile):
            self.assertEqual(
                self.client.get(f"/api/v1/public/doctors/{doctor.pk}/").status_code,
                404,
            )
        for doctor in (activation_required, hidden_profile):
            self.assertEqual(
                self.client.get(f"/api/v1/public/doctors/{doctor.pk}/").status_code,
                404,
            )
        self.assertFalse(PublicDoctorSerializer(activation_required).data["credential_verified"])
        self.assertEqual(
            self.client.get(f"/api/v1/public/doctors/{no_public_affiliation.pk}/").status_code,
            200,
        )
        self.assertEqual(self.client.get("/api/v1/public/doctors/999999/").status_code, 404)

    def test_public_affiliations_include_safe_status_labels_only(self):
        hospitals = [
            self.hospital,
            self.other_hospital,
            self.create_hospital("Disputed Public Hospital", "disputed-public@example.com", Hospital.Status.APPROVED),
            self.create_hospital("Pending Public Hospital", "pending-public@example.com", Hospital.Status.APPROVED),
            self.create_hospital("Rejected Public Hospital", "rejected-public@example.com", Hospital.Status.APPROVED),
            self.create_hospital("Revoked Public Hospital", "revoked-public@example.com", Hospital.Status.APPROVED),
        ]
        statuses = (
            DoctorHospitalAffiliation.Status.APPROVED,
            DoctorHospitalAffiliation.Status.ENDING_REQUESTED,
            DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
            DoctorHospitalAffiliation.Status.PENDING,
            DoctorHospitalAffiliation.Status.REJECTED,
            DoctorHospitalAffiliation.Status.REVOKED,
        )
        for hospital, affiliation_status in zip(hospitals, statuses):
            DoctorHospitalAffiliation.objects.create(
                doctor=self.verified_doctor,
                hospital=hospital,
                status=affiliation_status,
                is_active=affiliation_status != DoctorHospitalAffiliation.Status.REVOKED,
                rejection_reason="Private rejection detail.",
                ending_requested_by=self.verified_doctor.user,
                ending_reason="Private affiliation dispute detail.",
            )

        response = self.client.get(f"/api/v1/public/doctors/{self.verified_doctor.pk}/")

        self.assertEqual(response.status_code, 200, response.data)
        affiliations = response.data["affiliations"]
        self.assertEqual(len(affiliations), 3)
        public_statuses = {
            affiliation["status"]: affiliation["status_label"]
            for affiliation in affiliations
        }
        self.assertEqual(
            public_statuses,
            {
                DoctorHospitalAffiliation.Status.APPROVED: "Approved affiliation",
                DoctorHospitalAffiliation.Status.ENDING_REQUESTED: "Affiliation ending requested",
                DoctorHospitalAffiliation.Status.ENDING_DISPUTED: "Affiliation under review",
            },
        )
        for affiliation in affiliations:
            self.assertNotIn("rejection_reason", affiliation)
            self.assertNotIn("ending_reason", affiliation)
            self.assertNotIn("ending_requested_by_id", affiliation)
            self.assertNotIn("reviewed_by_id", affiliation)
            self.assertEqual(
                set(affiliation),
                {
                    "hospital_id",
                    "hospital_name",
                    "city",
                    "department_name",
                    "designation",
                    "status",
                    "status_label",
                },
            )

    def test_public_profile_listings_and_search_require_matching_approved_affiliation(self):
        self.department.name = "Target Cardiology"
        self.department.save(update_fields=["name"])
        self.hospital.city = "Pune"
        self.hospital.save(update_fields=["city"])
        self.other_hospital.city = "Mumbai"
        self.other_hospital.save(update_fields=["city"])
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.other_hospital,
            department=self.other_department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        valid_listing = HospitalDoctorListing.objects.create(
            hospital=self.other_hospital,
            linked_doctor=self.verified_doctor,
            display_name=self.verified_doctor.display_name,
            department=self.other_department,
        )
        invalid_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=self.verified_doctor,
            display_name=self.verified_doctor.display_name,
            department=self.department,
        )

        profile = self.client.get(f"/api/v1/public/doctors/{self.verified_doctor.pk}/")
        self.assertEqual(profile.status_code, 200, profile.data)
        self.assertEqual(
            [listing["id"] for listing in profile.data["hospital_listings"]],
            [valid_listing.pk],
        )
        self.assertNotIn(
            invalid_listing.pk,
            [listing["id"] for listing in profile.data["hospital_listings"]],
        )
        direct_serialization = PublicDoctorSerializer(self.verified_doctor).data
        self.assertEqual(
            [listing["id"] for listing in direct_serialization["hospital_listings"]],
            [valid_listing.pk],
        )

        for params in (
            {"hospital": str(self.hospital.pk)},
            {"hospital": self.hospital.name},
            {"department": str(self.department.pk)},
            {"department": self.department.name},
            {"city": "Pune"},
        ):
            with self.subTest(params=params):
                response = self.client.get("/api/v1/public/doctors/", params)
                self.assertEqual(response.status_code, 200, response.data)
                self.assertNotIn(
                    self.verified_doctor.pk,
                    [doctor["id"] for doctor in response.data["results"]],
                )

        valid_filters = (
            {"hospital": str(self.other_hospital.pk)},
            {"department": str(self.other_department.pk)},
            {"city": "Mumbai"},
        )
        for params in valid_filters:
            with self.subTest(params=params):
                response = self.client.get("/api/v1/public/doctors/", params)
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual(
                    [doctor["id"] for doctor in response.data["results"]],
                    [self.verified_doctor.pk],
                )

        multi_hospital_doctor = self.create_doctor(
            "multi-hospital-public-doctor@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=multi_hospital_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=multi_hospital_doctor,
            hospital=self.other_hospital,
            department=self.other_department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=multi_hospital_doctor,
            display_name=multi_hospital_doctor.display_name,
            department=self.department,
        )
        HospitalDoctorListing.objects.create(
            hospital=self.other_hospital,
            linked_doctor=multi_hospital_doctor,
            display_name=multi_hospital_doctor.display_name,
            department=self.other_department,
        )
        multi_profile = self.client.get(
            f"/api/v1/public/doctors/{multi_hospital_doctor.pk}/"
        )
        self.assertEqual(multi_profile.status_code, 200, multi_profile.data)
        self.assertEqual(len(multi_profile.data["hospital_listings"]), 2)
        directory = self.client.get("/api/v1/public/doctors/")
        returned_ids = [doctor["id"] for doctor in directory.data["results"]]
        self.assertEqual(returned_ids.count(multi_hospital_doctor.pk), 1)

    def test_resubmitted_doctor_is_hidden_until_reapproved_and_rejection_stays_hidden(self):
        doctor = self.verified_doctor
        affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        history_count = doctor.verification_events.count()
        doctor.verification_status = DoctorProfile.VerificationStatus.RESUBMITTED
        doctor.public_profile_visible = False
        doctor.save(update_fields=["verification_status", "public_profile_visible"])

        self.assertEqual(self.client.get("/api/v1/public/doctors/").data["count"], 0)
        self.assertEqual(self.client.get(f"/api/v1/public/doctors/{doctor.pk}/").status_code, 404)
        self.assertEqual(
            self.client.get(
                "/api/v1/public/doctors/",
                {"hospital": str(self.hospital.pk)},
            ).data["count"],
            0,
        )

        self.authenticate(self.superuser)
        approved = self.client.post(
            f"/api/v1/platform/doctors/registrations/{doctor.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.data)
        doctor.refresh_from_db()
        self.assertEqual(doctor.verification_status, DoctorProfile.VerificationStatus.APPROVED)
        self.assertTrue(doctor.public_profile_visible)
        self.assertEqual(self.client.get(f"/api/v1/public/doctors/{doctor.pk}/").status_code, 200)
        self.assertTrue(DoctorHospitalAffiliation.objects.filter(pk=affiliation.pk, is_active=True).exists())
        self.assertEqual(doctor.verification_events.count(), history_count + 1)

        doctor.verification_status = DoctorProfile.VerificationStatus.RESUBMITTED
        doctor.public_profile_visible = True
        doctor.save(update_fields=["verification_status", "public_profile_visible"])
        rejected = self.client.post(
            f"/api/v1/platform/doctors/registrations/{doctor.pk}/reject/",
            {"reason": "Updated credentials could not be verified."},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200, rejected.data)
        doctor.refresh_from_db()
        self.assertEqual(doctor.verification_status, DoctorProfile.VerificationStatus.REJECTED)
        self.assertFalse(doctor.public_profile_visible)
        self.assertEqual(self.client.get(f"/api/v1/public/doctors/{doctor.pk}/").status_code, 404)
        self.assertTrue(DoctorHospitalAffiliation.objects.filter(pk=affiliation.pk).exists())

    def test_public_doctor_search_filters_combine_and_pagination_is_supported(self):
        self.verified_doctor.display_name = "Verified Cardiology Specialist"
        self.verified_doctor.experience_years = 12
        self.verified_doctor.save(update_fields=["display_name", "experience_years"])
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        second_doctor = self.create_doctor(
            "verified-pediatrician@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        second_doctor.display_name = "Verified Pediatrics Specialist"
        second_doctor.specialization = "Pediatrics"
        second_doctor.experience_years = 5
        second_doctor.save(update_fields=["display_name", "specialization", "experience_years"])
        DoctorHospitalAffiliation.objects.create(
            doctor=second_doctor,
            hospital=self.other_hospital,
            department=self.other_department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )

        cases = (
            ({"name": "Cardiology Specialist"}, [self.verified_doctor.pk]),
            ({"specialization": "pedi"}, [second_doctor.pk]),
            ({"hospital": str(self.hospital.pk)}, [self.verified_doctor.pk]),
            ({"hospital": self.other_hospital.name}, [second_doctor.pk]),
            ({"department": str(self.department.pk)}, [self.verified_doctor.pk]),
            ({"min_experience": "10"}, [self.verified_doctor.pk]),
            (
                {
                    "name": "Verified",
                    "specialization": "cardio",
                    "hospital": str(self.hospital.pk),
                    "department": str(self.department.pk),
                    "min_experience": "10",
                },
                [self.verified_doctor.pk],
            ),
        )
        for params, expected_ids in cases:
            with self.subTest(params=params):
                response = self.client.get("/api/v1/public/doctors/", params)
                self.assertEqual(response.status_code, 200)
                self.assertEqual([item["id"] for item in response.data["results"]], expected_ids)

        first_page = self.client.get("/api/v1/public/doctors/", {"page_size": 1})
        self.assertEqual(first_page.status_code, 200)
        self.assertEqual(first_page.data["count"], 2)
        self.assertIsNotNone(first_page.data["next"])
        second_page = self.client.get("/api/v1/public/doctors/", {"page_size": 1, "page": 2})
        self.assertEqual(second_page.status_code, 200)
        self.assertIsNotNone(second_page.data["previous"])
        self.assertEqual(len(second_page.data["results"]), 1)

    def test_combined_hospital_department_and_location_filters_share_one_affiliation(self):
        third_hospital = self.create_hospital(
            "Third Filter Hospital",
            "third-filter-hospital@example.com",
            Hospital.Status.APPROVED,
        )
        third_department = Department.objects.create(hospital=third_hospital, name="Oncology")
        self.hospital.city = "Pune"
        self.hospital.save(update_fields=["city"])
        self.other_hospital.city = "Mumbai"
        self.other_hospital.save(update_fields=["city"])
        third_hospital.city = "Chennai"
        third_hospital.save(update_fields=["city"])

        mismatched_doctor = self.create_doctor(
            "mismatched-affiliations@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=mismatched_doctor,
            hospital=self.hospital,
            department=Department.objects.create(hospital=self.hospital, name="Oncology"),
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=mismatched_doctor,
            hospital=self.other_hospital,
            department=self.other_department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=mismatched_doctor,
            hospital=third_hospital,
            department=third_department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )

        matching_doctor = self.create_doctor(
            "matching-affiliation@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=matching_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )

        params = {
            "hospital": str(self.hospital.pk),
            "department": "Cardiology",
            "city": "Pune",
        }
        response = self.client.get("/api/v1/public/doctors/", params)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([doctor["id"] for doctor in response.data["results"]], [matching_doctor.pk])

    def test_department_head_must_be_verified_and_affiliated_to_same_hospital(self):
        self.authenticate(self.hospital_admin)
        path = f"/api/v1/hospitals/{self.hospital.pk}/departments/"
        unverified = self.client.post(
            path,
            {"name": "Unverified Head Department", "head_of_department": self.doctor.user_id},
            format="json",
        )
        self.assertEqual(unverified.status_code, 400)
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.other_hospital,
            department=self.other_department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        wrong_hospital = self.client.post(
            path,
            {"name": "Wrong Hospital Department", "head_of_department": self.verified_doctor.user_id},
            format="json",
        )
        self.assertEqual(wrong_hospital.status_code, 400)
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        valid = self.client.post(
            path,
            {"name": "Verified Head Department", "head_of_department": self.verified_doctor.user_id},
            format="json",
        )
        self.assertEqual(valid.status_code, 201, valid.data)
        self.assertEqual(valid.data["head_of_department_name"], self.verified_doctor.display_name)

    def test_affiliation_ending_request_confirmation_and_dispute_resolution_use_revoked(self):
        affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )

        self.authenticate(self.verified_doctor.user)
        requested = self.client.post(
            f"/api/v1/doctors/affiliations/{affiliation.pk}/end/",
            {"reason": "Doctor is leaving the hospital."},
            format="json",
        )
        self.assertEqual(requested.status_code, 200, requested.data)
        affiliation.refresh_from_db()
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.ENDING_REQUESTED)
        self.assertTrue(affiliation.is_active)

        self.authenticate(self.hospital_admin)
        confirmed = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{affiliation.pk}/respond-ending/",
            {"action": "confirm"},
            format="json",
        )
        self.assertEqual(confirmed.status_code, 200, confirmed.data)
        affiliation.refresh_from_db()
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.REVOKED)
        self.assertFalse(affiliation.is_active)
        self.assertIsNotNone(affiliation.ending_requested_at)
        self.assertIsNotNone(affiliation.ending_resolved_at)
        self.assertEqual(affiliation.ending_requested_by, self.verified_doctor.user)
        self.assertEqual(
            affiliation.status_events.filter(new_status=DoctorHospitalAffiliation.Status.REVOKED).count(),
            1,
        )

        disputed_affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        self.authenticate(self.doctor.user)
        self.client.post(
            f"/api/v1/doctors/affiliations/{disputed_affiliation.pk}/end/",
            {"reason": "Requested by doctor."},
            format="json",
        )
        disputed_affiliation.refresh_from_db()
        self.assertTrue(disputed_affiliation.is_active)

        self.authenticate(self.hospital_admin)
        disputed = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{disputed_affiliation.pk}/respond-ending/",
            {"action": "dispute", "reason": "The affiliation should remain active."},
            format="json",
        )
        self.assertEqual(disputed.status_code, 200, disputed.data)
        disputed_affiliation.refresh_from_db()
        self.assertEqual(disputed_affiliation.status, DoctorHospitalAffiliation.Status.ENDING_DISPUTED)
        self.assertTrue(disputed_affiliation.is_active)

        self.authenticate(self.superuser)
        disputes = self.client.get("/api/v1/platform/doctors/affiliation-ending-disputes/")
        self.assertEqual(disputes.status_code, 200, disputes.data)
        self.assertNotIn("doctor_email", str(disputes.data))
        self.assertNotIn("doctor_phone", str(disputes.data))
        resolved = self.client.post(
            f"/api/v1/platform/doctors/affiliation-ending-disputes/{disputed_affiliation.pk}/resolve/",
            {"action": "end", "reason": "Ending approved after review."},
            format="json",
        )
        self.assertEqual(resolved.status_code, 200, resolved.data)
        disputed_affiliation.refresh_from_db()
        self.assertEqual(disputed_affiliation.status, DoctorHospitalAffiliation.Status.REVOKED)
        self.assertFalse(disputed_affiliation.is_active)
        self.assertIsNotNone(disputed_affiliation.ending_resolved_at)
        self.assertEqual(
            list(disputed_affiliation.status_events.order_by("created_at").values_list("new_status", flat=True)),
            [
                DoctorHospitalAffiliation.Status.ENDING_REQUESTED,
                DoctorHospitalAffiliation.Status.ENDING_DISPUTED,
                DoctorHospitalAffiliation.Status.REVOKED,
            ],
        )

    def test_platform_admin_maintaining_affiliation_keeps_it_approved_and_active(self):
        affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        self.authenticate(self.hospital_admin)
        requested = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{affiliation.pk}/end/",
            {"reason": "Hospital staffing review."},
            format="json",
        )
        self.assertEqual(requested.status_code, 200, requested.data)

        self.authenticate(self.doctor.user)
        disputed = self.client.post(
            f"/api/v1/doctors/affiliations/{affiliation.pk}/respond-ending/",
            {"action": "dispute", "reason": "I remain employed here."},
            format="json",
        )
        self.assertEqual(disputed.status_code, 200, disputed.data)

        self.authenticate(self.superuser)
        maintained = self.client.post(
            f"/api/v1/platform/doctors/affiliation-ending-disputes/{affiliation.pk}/resolve/",
            {"action": "maintain", "reason": "Employment confirmed."},
            format="json",
        )
        self.assertEqual(maintained.status_code, 200, maintained.data)
        affiliation.refresh_from_db()
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.APPROVED)
        self.assertTrue(affiliation.is_active)
        self.assertIsNotNone(affiliation.ending_resolved_at)
        self.assertEqual(affiliation.status_events.count(), 3)

    def test_hospital_listing_schedule_validation_and_valid_multiple_slots(self):
        self.authenticate(self.hospital_admin)
        path = f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/"
        invalid_schedules = (
            [{"day": "funday", "start": "09:00", "end": "10:00"}],
            [{"day": "monday", "start": "9:00", "end": "10:00"}],
            [{"day": "monday", "start": "09:00", "end": "17:0"}],
            [{"day": "monday", "start": "10:00", "end": "09:00"}],
            [{"day": "monday", "start": "09:00", "end": "09:00"}],
            [
                {"day": "monday", "start": "09:00", "end": "12:00"},
                {"day": "monday", "start": "11:30", "end": "13:00"},
            ],
        )
        for index, schedule in enumerate(invalid_schedules):
            with self.subTest(schedule=schedule):
                response = self.client.post(
                    path,
                    {"display_name": f"Invalid Schedule Doctor {index}", "schedule": schedule},
                    format="json",
                )
                self.assertEqual(response.status_code, 400, response.data)

        valid = self.client.post(
            path,
            {
                "display_name": "Valid Schedule Doctor",
                "schedule": [
                    {"day": "Monday", "start": "09:00", "end": "12:00"},
                    {"day": "monday", "start": "13:00", "end": "16:00"},
                ],
            },
            format="json",
        )
        self.assertEqual(valid.status_code, 201, valid.data)
        self.assertEqual(
            valid.data["schedule"],
            [
                {"day": "monday", "start": "09:00", "end": "12:00"},
                {"day": "monday", "start": "13:00", "end": "16:00"},
            ],
        )

    def test_hospital_listing_and_claim_decisions_are_tenant_scoped(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Tenant Scoped Listing",
        )
        claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.PENDING,
        )
        self.authenticate(self.other_hospital_admin)
        target_listings_url = f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/"
        self.assertEqual(self.client.get(target_listings_url).status_code, 403)
        self.assertEqual(
            self.client.post(target_listings_url, {"display_name": "Unauthorized listing"}, format="json").status_code,
            403,
        )
        self.assertEqual(self.client.get(f"{target_listings_url}{listing.pk}/").status_code, 403)
        self.assertEqual(
            self.client.patch(f"{target_listings_url}{listing.pk}/", {"display_name": "Hijacked"}, format="json").status_code,
            403,
        )
        other_listings_url = f"/api/v1/hospitals/{self.other_hospital.pk}/doctor-listings/"
        self.assertEqual(self.client.get(other_listings_url).data["count"], 0)
        self.assertEqual(self.client.get(f"{other_listings_url}{listing.pk}/").status_code, 404)
        self.assertEqual(
            self.client.patch(f"{other_listings_url}{listing.pk}/", {"display_name": "Hijacked"}, format="json").status_code,
            404,
        )
        other_claims_url = f"/api/v1/hospitals/{self.other_hospital.pk}/doctor-listing-claims/"
        self.assertEqual(self.client.get(other_claims_url).data["count"], 0)
        self.assertEqual(
            self.client.post(f"{other_claims_url}{claim.pk}/approve/", {}, format="json").status_code,
            404,
        )
        self.assertEqual(
            self.client.post(
                f"{other_claims_url}{claim.pk}/reject/",
                {"reason": "Unauthorized tenant decision."},
                format="json",
            ).status_code,
            404,
        )
        target_claims_url = f"/api/v1/hospitals/{self.hospital.pk}/doctor-listing-claims/"
        self.assertEqual(
            self.client.post(f"{target_claims_url}{claim.pk}/approve/", {}, format="json").status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                f"{target_claims_url}{claim.pk}/reject/",
                {"reason": "Unauthorized tenant decision."},
                format="json",
            ).status_code,
            403,
        )
        listing.refresh_from_db()
        claim.refresh_from_db()
        self.assertIsNone(listing.linked_doctor_id)
        self.assertEqual(claim.status, DoctorListingClaim.Status.PENDING)

    def test_doctor_listing_claims_are_ordered_newest_first_stably(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Claim Ordering Listing",
        )
        now = timezone.now()
        older = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.REJECTED,
            created_at=now - timedelta(minutes=1),
        )
        newer = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.CANCELLED,
            created_at=now,
        )
        same_timestamp_newer_id = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.REJECTED,
            created_at=now,
        )
        self.authenticate(self.verified_doctor.user)

        response = self.client.get("/api/v1/doctors/listing-claims/")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(
            [claim["id"] for claim in response.data["results"]],
            [same_timestamp_newer_id.pk, newer.pk, older.pk],
        )

    def test_rejected_claim_resubmission_creates_linked_new_claim(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Claim Resubmission Test",
            specialization="Cardiology",
            created_by=self.hospital_admin,
        )
        old_claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor.doctor_profile if hasattr(self.verified_doctor, "doctor_profile") else self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.REJECTED,
            hospital_decision=DoctorListingClaim.HospitalDecision.REJECTED,
            hospital_decision_reason="Identity evidence is unclear.",
            hospital_decided_by=self.hospital_admin,
            dispute_reason="",
        )

        old_claim.refresh_from_db()
        old_snapshot = (
            old_claim.status,
            old_claim.hospital_decision,
            old_claim.hospital_decision_reason,
            old_claim.hospital_decided_by_id,
        )

        self.authenticate(self.verified_doctor.user)
        response = self.client.post(
            f"/api/v1/doctors/listing-claims/{old_claim.pk}/resubmit/",
            {"reason": "Updated identity evidence is included."},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        new_claim = DoctorListingClaim.objects.get(pk=response.data["id"])
        old_claim.refresh_from_db()
        self.assertEqual(new_claim.status, DoctorListingClaim.Status.PENDING)
        self.assertEqual(new_claim.previous_claim_id, old_claim.pk)
        self.assertEqual(
            (
                old_claim.status,
                old_claim.hospital_decision,
                old_claim.hospital_decision_reason,
                old_claim.hospital_decided_by_id,
            ),
            old_snapshot,
        )
        self.assertEqual(
            old_claim.events.count(),
            DoctorListingClaimEvent.objects.filter(claim=old_claim).count(),
        )

        duplicate = self.client.post(
            f"/api/v1/doctors/listing-claims/{old_claim.pk}/resubmit/",
            {"reason": "Another attempt."},
            format="json",
        )
        self.assertIn(duplicate.status_code, (400, 409))

    def test_dispute_rejects_historical_claim_when_another_active_claim_exists(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Historical Claim Conflict",
        )
        historical_claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.REJECTED,
        )
        DoctorListingClaimEvent.objects.create(
            claim=historical_claim,
            previous_status=DoctorListingClaim.Status.PENDING,
            new_status=DoctorListingClaim.Status.REJECTED,
            reason="Previous rejection.",
        )
        active_claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.PENDING,
        )
        active_event_count = active_claim.events.count()
        historical_event_count = historical_claim.events.count()

        self.authenticate(self.verified_doctor.user)
        response = self.client.post(
            f"/api/v1/doctors/listing-claims/{historical_claim.pk}/dispute/",
            {"reason": "Please reconsider the earlier decision."},
            format="json",
        )

        self.assertEqual(response.status_code, 409, response.data)
        self.assertIn("active claim", response.data["error"]["message"].lower())
        historical_claim.refresh_from_db()
        active_claim.refresh_from_db()
        self.assertEqual(historical_claim.status, DoctorListingClaim.Status.REJECTED)
        self.assertEqual(active_claim.status, DoctorListingClaim.Status.PENDING)
        self.assertEqual(historical_claim.events.count(), historical_event_count)
        self.assertEqual(active_claim.events.count(), active_event_count)

    def test_dispute_integrity_race_returns_conflict_without_changing_history(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Claim Integrity Race",
        )
        claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.REJECTED,
        )
        event_count = claim.events.count()
        self.authenticate(self.verified_doctor.user)

        with patch.object(DoctorListingClaim, "save", side_effect=IntegrityError("unique constraint race")):
            response = self.client.post(
                f"/api/v1/doctors/listing-claims/{claim.pk}/dispute/",
                {"reason": "Please reconsider the earlier decision."},
                format="json",
            )

        self.assertEqual(response.status_code, 409, response.data)
        claim.refresh_from_db()
        self.assertEqual(claim.status, DoctorListingClaim.Status.REJECTED)
        self.assertEqual(claim.events.count(), event_count)

    def test_platform_dispute_approval_conflicts_with_another_active_claim(self):
        for index, active_status in enumerate((
            DoctorListingClaim.Status.PENDING,
            DoctorListingClaim.Status.DISPUTED,
        )):
            with self.subTest(active_status=active_status):
                listing = HospitalDoctorListing.objects.create(
                    hospital=self.hospital,
                    display_name=f"Platform Conflict Listing {index}",
                )
                claim = DoctorListingClaim.objects.create(
                    doctor=self.verified_doctor,
                    listing=listing,
                    status=DoctorListingClaim.Status.DISPUTED,
                )
                DoctorListingClaimEvent.objects.create(
                    claim=claim,
                    previous_status=DoctorListingClaim.Status.REJECTED,
                    new_status=DoctorListingClaim.Status.DISPUTED,
                    reason="Doctor disputed the rejection.",
                )
                event_count = claim.events.count()
                conflicting_claim = {
                    "id": claim.pk + 1000,
                    "listing_id": listing.pk,
                    "status": active_status,
                }
                conflicting_queryset = MagicMock()

                def exclude_current_claim(*, pk):
                    filtered_queryset = MagicMock()
                    filtered_queryset.exists.return_value = (
                        conflicting_claim["id"] != pk
                        and conflicting_claim["listing_id"] == listing.pk
                        and conflicting_claim["status"] in (
                            DoctorListingClaim.Status.PENDING,
                            DoctorListingClaim.Status.DISPUTED,
                        )
                    )
                    return filtered_queryset

                conflicting_queryset.exclude.side_effect = exclude_current_claim

                self.authenticate(self.superuser)
                with patch(
                    "apps.doctors.views.DoctorListingClaim.objects.filter",
                    return_value=conflicting_queryset,
                ) as filter_claims:
                    response = self.client.post(
                        f"/api/v1/platform/doctors/listing-claims/disputes/{claim.pk}/resolve/",
                        {"decision": "approved", "reason": "Approval requested."},
                        format="json",
                    )

                self.assertEqual(response.status_code, 409, response.data)
                self.assertIn("active claim", response.data["error"]["message"].lower())
                filter_claims.assert_called_once_with(
                    listing_id=listing.pk,
                    status__in=(
                        DoctorListingClaim.Status.PENDING,
                        DoctorListingClaim.Status.DISPUTED,
                    ),
                )
                conflicting_queryset.exclude.assert_called_once_with(pk=claim.pk)
                claim.refresh_from_db()
                listing.refresh_from_db()
                self.assertEqual(claim.status, DoctorListingClaim.Status.DISPUTED)
                self.assertEqual(claim.events.count(), event_count)
                self.assertIsNone(listing.linked_doctor_id)

    def test_platform_dispute_approval_excludes_current_claim_and_links_on_success(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Platform Valid Dispute Approval",
        )
        claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.DISPUTED,
        )
        DoctorListingClaimEvent.objects.create(
            claim=claim,
            previous_status=DoctorListingClaim.Status.REJECTED,
            new_status=DoctorListingClaim.Status.DISPUTED,
            reason="Doctor disputed the rejection.",
        )
        event_count = claim.events.count()
        self.authenticate(self.superuser)

        response = self.client.post(
            f"/api/v1/platform/doctors/listing-claims/disputes/{claim.pk}/resolve/",
            {"decision": "approved", "reason": "Credentials and identity confirmed."},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        claim.refresh_from_db()
        listing.refresh_from_db()
        self.assertEqual(claim.status, DoctorListingClaim.Status.APPROVED)
        self.assertEqual(claim.events.count(), event_count + 1)
        self.assertEqual(listing.linked_doctor, self.verified_doctor)

    def test_platform_dispute_rejection_preserves_unlinked_listing_and_history(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Platform Rejected Dispute",
        )
        claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.DISPUTED,
        )
        event_count = claim.events.count()
        self.authenticate(self.superuser)

        response = self.client.post(
            f"/api/v1/platform/doctors/listing-claims/disputes/{claim.pk}/resolve/",
            {"decision": "rejected", "reason": "The original decision stands."},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        claim.refresh_from_db()
        listing.refresh_from_db()
        self.assertEqual(claim.status, DoctorListingClaim.Status.REJECTED)
        self.assertEqual(claim.events.count(), event_count + 1)
        self.assertIsNone(listing.linked_doctor_id)

    def test_platform_dispute_approval_integrity_race_returns_conflict(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Platform Dispute Integrity Race",
        )
        claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.DISPUTED,
        )
        event_count = claim.events.count()
        self.authenticate(self.superuser)

        with patch.object(DoctorListingClaim, "save", side_effect=IntegrityError("unique constraint race")):
            response = self.client.post(
                f"/api/v1/platform/doctors/listing-claims/disputes/{claim.pk}/resolve/",
                {"decision": "approved", "reason": "Credentials confirmed."},
                format="json",
            )

        self.assertEqual(response.status_code, 409, response.data)
        claim.refresh_from_db()
        listing.refresh_from_db()
        self.assertEqual(claim.status, DoctorListingClaim.Status.DISPUTED)
        self.assertEqual(claim.events.count(), event_count)
        self.assertIsNone(listing.linked_doctor_id)

    def test_hospital_listing_languages_are_normalized_validated_and_public(self):
        self.authenticate(self.hospital_admin)
        listings_url = f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/"
        created = self.client.post(
            listings_url,
            {
                "display_name": "Language Test Doctor",
                "languages": [" English ", "Hindi"],
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        listing_id = created.data["id"]
        self.assertEqual(created.data["languages"], ["English", "Hindi"])

        empty_languages = self.client.patch(
            f"{listings_url}{listing_id}/",
            {"languages": []},
            format="json",
        )
        self.assertEqual(empty_languages.status_code, 200, empty_languages.data)
        self.assertEqual(empty_languages.data["languages"], [])

        for invalid_languages in (["English", " english "], ["  "], "English", ["English", 3]):
            with self.subTest(languages=invalid_languages):
                invalid = self.client.patch(
                    f"{listings_url}{listing_id}/",
                    {"languages": invalid_languages},
                    format="json",
                )
                self.assertEqual(invalid.status_code, 400, invalid.data)

        updated = self.client.patch(
            f"{listings_url}{listing_id}/",
            {"languages": [" Marathi "]},
            format="json",
        )
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data["languages"], ["Marathi"])

        listing = HospitalDoctorListing.objects.get(pk=listing_id)
        listing.linked_doctor = self.verified_doctor
        listing.save(update_fields=["linked_doctor", "updated_at"])
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        public = self.client.get(
            "/api/v1/public/doctors/hospital-listings/",
            {"hospital": self.hospital.pk},
        )
        self.assertEqual(public.status_code, 200, public.data)
        public_listing = next(item for item in public.data["results"] if item["id"] == listing_id)
        self.assertEqual(public_listing["languages"], ["Marathi"])
        self.assertNotIn("linked_doctor_id", public_listing)

    def test_public_hospital_listings_require_approved_doctor_and_exact_affiliation(self):
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.other_hospital,
            department=self.other_department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        # Additional non-approved affiliations must not multiply an eligible listing.
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.REJECTED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.REVOKED,
        )
        target_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=self.verified_doctor,
            display_name="Eligible Target Listing",
        )
        other_listing = HospitalDoctorListing.objects.create(
            hospital=self.other_hospital,
            linked_doctor=self.verified_doctor,
            display_name="Eligible Other Listing",
        )

        target_response = self.client.get(
            "/api/v1/public/doctors/hospital-listings/",
            {"hospital": self.hospital.pk},
        )
        other_response = self.client.get(
            "/api/v1/public/doctors/hospital-listings/",
            {"hospital": self.other_hospital.pk},
        )

        self.assertEqual(target_response.status_code, 200, target_response.data)
        self.assertEqual(other_response.status_code, 200, other_response.data)
        self.assertEqual([row["id"] for row in target_response.data["results"]], [target_listing.pk])
        self.assertEqual([row["id"] for row in other_response.data["results"]], [other_listing.pk])
        self.assertEqual(target_response.data["results"][0]["doctor_profile_id"], self.verified_doctor.pk)
        self.assertTrue(target_response.data["results"][0]["credential_verified"])
        self.assertFalse(target_response.data["results"][0]["credential_under_review"])
        for private_field in (
            "registration_number",
            "verification_documents",
            "rejection_reason",
            "activation_token",
            "internal_notes",
        ):
            self.assertNotIn(private_field, target_response.data["results"][0])

    def test_public_hospital_listings_exclude_ineligible_listing_and_doctor_cases(self):
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        eligible_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=self.verified_doctor,
            display_name="Only Eligible Listing",
        )

        unclaimed_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Unclaimed Listing",
        )
        no_affiliation_doctor = self.create_doctor(
            "no-affiliation-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        no_affiliation_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=no_affiliation_doctor,
            display_name="No Affiliation Listing",
        )

        pending_doctor = self.create_doctor(
            "pending-affiliation-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=pending_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.PENDING,
        )
        pending_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=pending_doctor,
            display_name="Pending Affiliation Listing",
        )

        rejected_doctor = self.create_doctor(
            "rejected-affiliation-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=rejected_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.REJECTED,
        )
        rejected_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=rejected_doctor,
            display_name="Rejected Affiliation Listing",
        )

        other_hospital_doctor = self.create_doctor(
            "other-hospital-only-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=other_hospital_doctor,
            hospital=self.other_hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        other_hospital_only_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=other_hospital_doctor,
            display_name="Different Hospital Affiliation Listing",
        )

        unverified_doctor = self.create_doctor(
            "unverified-listing@example.com",
            status=DoctorProfile.VerificationStatus.PENDING,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=unverified_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        unverified_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=unverified_doctor,
            display_name="Unverified Doctor Listing",
        )

        inactive_doctor = self.create_doctor(
            "inactive-account-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        inactive_doctor.user.is_active = False
        inactive_doctor.user.save(update_fields=["is_active"])
        DoctorHospitalAffiliation.objects.create(
            doctor=inactive_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        inactive_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=inactive_doctor,
            display_name="Inactive Account Listing",
        )

        inactive_profile_doctor = self.create_doctor(
            "inactive-profile-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        inactive_profile_doctor.is_active = False
        inactive_profile_doctor.save(update_fields=["is_active"])
        DoctorHospitalAffiliation.objects.create(
            doctor=inactive_profile_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        inactive_profile_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=inactive_profile_doctor,
            display_name="Inactive Profile Listing",
        )

        activation_required_doctor = self.create_doctor(
            "activation-required-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        activation_required_doctor.user.activation_required = True
        activation_required_doctor.user.save(update_fields=["activation_required"])
        DoctorHospitalAffiliation.objects.create(
            doctor=activation_required_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        activation_required_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=activation_required_doctor,
            display_name="Activation Required Listing",
        )

        hidden_doctor = self.create_doctor(
            "hidden-public-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        hidden_doctor.public_profile_visible = False
        hidden_doctor.save(update_fields=["public_profile_visible"])
        DoctorHospitalAffiliation.objects.create(
            doctor=hidden_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        hidden_profile_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=hidden_doctor,
            display_name="Hidden Profile Listing",
        )

        inactive_affiliation_doctor = self.create_doctor(
            "inactive-affiliation-listing@example.com",
            status=DoctorProfile.VerificationStatus.APPROVED,
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=inactive_affiliation_doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
            is_active=False,
        )
        inactive_affiliation_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=inactive_affiliation_doctor,
            display_name="Inactive Affiliation Listing",
        )

        inactive_listing_record = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            linked_doctor=self.verified_doctor,
            display_name="Inactive Listing Record",
            is_active=False,
        )

        response = self.client.get(
            "/api/v1/public/doctors/hospital-listings/",
            {"hospital": self.hospital.pk},
        )

        self.assertEqual(response.status_code, 200, response.data)
        returned_ids = [row["id"] for row in response.data["results"]]
        self.assertEqual(returned_ids, [eligible_listing.pk])
        for excluded_listing in (
            unclaimed_listing,
            no_affiliation_listing,
            pending_listing,
            rejected_listing,
            other_hospital_only_listing,
            unverified_listing,
            inactive_listing,
            inactive_profile_listing,
            activation_required_listing,
            hidden_profile_listing,
            inactive_affiliation_listing,
            inactive_listing_record,
        ):
            with self.subTest(listing=excluded_listing.display_name):
                self.assertNotIn(excluded_listing.pk, returned_ids)

    def test_public_hospital_listings_are_empty_for_unapproved_hospitals(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.pending_hospital,
            linked_doctor=self.verified_doctor,
            display_name="Pending Hospital Listing",
        )
        DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.pending_hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )

        response = self.client.get(
            "/api/v1/public/doctors/hospital-listings/",
            {"hospital": self.pending_hospital.pk},
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["count"], 0)
        self.assertNotIn(listing.pk, [row["id"] for row in response.data["results"]])

    def test_listing_audit_create_edit_deactivate_restore_and_claim_link(self):
        self.authenticate(self.hospital_admin)
        created = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/",
            {
                "display_name": "Audit Test Doctor",
                "specialization": "Neurology",
                "experience_years": 12,
                "currency": "INR",
                "schedule": [],
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        listing = HospitalDoctorListing.objects.get(pk=created.data["id"])
        self.assertTrue(
            listing.audit_events.filter(
                action=HospitalDoctorListingAudit.Action.CREATE,
                actor=self.hospital_admin,
            ).exists()
        )

        edited = self.client.patch(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/{listing.pk}/",
            {"designation": "Senior Consultant"},
            format="json",
        )
        self.assertEqual(edited.status_code, 200, edited.data)
        self.assertTrue(listing.audit_events.filter(action=HospitalDoctorListingAudit.Action.EDIT).exists())

        missing_reason = self.client.patch(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/{listing.pk}/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(missing_reason.status_code, 400)
        audit_count = listing.audit_events.count()

        deactivated = self.client.patch(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/{listing.pk}/",
            {"is_active": False, "reason": "Temporary hospital closure."},
            format="json",
        )
        self.assertEqual(deactivated.status_code, 200, deactivated.data)
        self.assertTrue(listing.audit_events.filter(action=HospitalDoctorListingAudit.Action.DEACTIVATE).exists())

        restored = self.client.patch(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-listings/{listing.pk}/",
            {"is_active": True, "reason": "Hospital reopened."},
            format="json",
        )
        self.assertEqual(restored.status_code, 200, restored.data)
        self.assertTrue(listing.audit_events.filter(action=HospitalDoctorListingAudit.Action.RESTORE).exists())
        self.assertGreater(listing.audit_events.count(), audit_count)

        claim = DoctorListingClaim.objects.create(
            doctor=self.verified_doctor,
            listing=listing,
            status=DoctorListingClaim.Status.PENDING,
        )
        approved_claim = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-listing-claims/{claim.pk}/approve/",
            {"reason": "Identity confirmed."},
            format="json",
        )
        self.assertEqual(approved_claim.status_code, 200, approved_claim.data)
        listing.refresh_from_db()
        self.assertEqual(listing.linked_doctor, self.verified_doctor)
        self.assertTrue(
            listing.audit_events.filter(
                action=HospitalDoctorListingAudit.Action.CLAIM_LINK,
                actor=self.hospital_admin,
            ).exists()
        )

    def test_hospital_roster_and_public_profile_exclude_resubmitted_doctor(self):
        affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.verified_doctor,
            hospital=self.hospital,
            department=self.department,
            status=DoctorHospitalAffiliation.Status.APPROVED,
        )
        self.verified_doctor.public_profile_visible = True
        self.verified_doctor.verification_status = DoctorProfile.VerificationStatus.RESUBMITTED
        self.verified_doctor.save(update_fields=["public_profile_visible", "verification_status"])

        self.authenticate(self.hospital_admin)
        roster = self.client.get(f"/api/v1/hospitals/{self.hospital.pk}/doctors/")
        self.assertEqual(roster.status_code, 200)
        self.assertNotIn(
            self.verified_doctor.pk,
            [doctor["id"] for doctor in roster.data["results"]],
        )

        public = self.client.get(f"/api/v1/public/doctors/{self.verified_doctor.pk}/")
        self.assertEqual(public.status_code, 404)
        directory = self.client.get("/api/v1/public/doctors/")
        self.assertEqual(directory.status_code, 200, directory.data)
        self.assertNotIn(
            self.verified_doctor.pk,
            [doctor["id"] for doctor in directory.data["results"]],
        )


class DoctorInvitationApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.platform_admin = User.objects.create_superuser(
            email="invitation-platform@example.com",
            password="TestPassword123!",
            full_name="Invitation Platform Admin",
        )
        grant_role(self.platform_admin, "platform_admin", granted_by=self.platform_admin)
        self.hospital_admin = User.objects.create_user(
            email="invitation-admin@example.com",
            password="TestPassword123!",
            full_name="Invitation Hospital Admin",
        )
        self.hospital = Hospital.objects.create(
            name="Invitation Hospital",
            hospital_type="Private",
            address="1 Invite Road",
            city="Delhi",
            state="Delhi",
            postal_code="110001",
            contact_email="invite-hospital@example.com",
            contact_phone="+91 90000 11111",
            status=Hospital.Status.APPROVED,
        )
        HospitalAdminMembership.objects.create(
            user=self.hospital_admin,
            hospital=self.hospital,
            granted_by=self.platform_admin,
        )
        self.department = Department.objects.create(hospital=self.hospital, name="Cardiology")
        self.doctor_user = User.objects.create_user(
            email="invitation-doctor@example.com",
            password="TestPassword123!",
            full_name="Invitation Doctor",
        )
        grant_role(self.doctor_user, "doctor", granted_by=self.platform_admin)
        self.doctor = DoctorProfile.objects.create(
            user=self.doctor_user,
            display_name="Dr Invitation",
            qualifications="MBBS, MD",
            specialization="Cardiology",
            registration_number="INV-123",
            experience_years=6,
            verification_status=DoctorProfile.VerificationStatus.APPROVED,
            public_profile_visible=True,
            is_active=True,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def create_doctor(self, email, *, is_active=True, activation_required=False, verification_status=None):
        user = User.objects.create_user(
            email=email,
            password="TestPassword123!",
            full_name=email.split("@")[0],
            is_active=is_active,
            activation_required=activation_required,
        )
        grant_role(user, "doctor", granted_by=self.platform_admin)
        doctor = DoctorProfile.objects.create(
            user=user,
            display_name=email.split("@")[0],
            qualifications="MBBS",
            specialization="Cardiology",
            registration_number=f"REG-{user.pk}",
            experience_years=5,
            verification_status=verification_status or DoctorProfile.VerificationStatus.APPROVED,
            public_profile_visible=True,
        )
        return user, doctor

    def create_invitation(self, doctor=None, hospital=None, *, status=DoctorHospitalInvitation.Status.PENDING, expires_at=None):
        doctor = doctor or self.doctor
        hospital = hospital or self.hospital
        return DoctorHospitalInvitation.objects.create(
            hospital=hospital,
            doctor=doctor,
            designation="Consultant",
            status=status,
            token_hash=hashlib.sha256(f"invitation-{doctor.pk}-{hospital.pk}-{status}".encode()).hexdigest(),
            invited_by=self.hospital_admin,
            expires_at=expires_at or timezone.now() + timedelta(days=7),
        )

    @patch("apps.doctors.views.send_mail")
    def test_invitation_acceptance_creates_pending_affiliation_and_duplicate_is_blocked(self, send_mail_mock):
        send_mail_mock.return_value = 1
        raw_token = "raw-only-test-token"
        self.authenticate(self.hospital_admin)
        with patch("apps.doctors.views.secrets.token_urlsafe", return_value=raw_token):
            create = self.client.post(
                f"/api/v1/hospitals/{self.hospital.pk}/doctor-invitations/",
                {"doctor": self.doctor.pk, "department": self.department.pk, "designation": "Consultant"},
                format="json",
            )
        self.assertEqual(create.status_code, 201, create.data)
        self.assertTrue(create.data["email_notification_sent"])
        self.assertNotIn(raw_token, str(create.data))
        self.assertNotIn("token_hash", create.data)
        invitation = DoctorHospitalInvitation.objects.get(pk=create.data["id"])
        self.assertEqual(invitation.token_hash, hashlib.sha256(raw_token.encode()).hexdigest())
        email_body = send_mail_mock.call_args.args[1]
        self.assertIn("/login", email_body)
        self.assertIn("Hospital Affiliations", email_body)
        self.assertNotIn(raw_token, email_body)
        self.assertNotIn("TestPassword", email_body)
        invitation_id = create.data["id"]
        directory = self.client.get(f"/api/v1/hospitals/{self.hospital.pk}/doctor-directory/")
        self.assertNotIn(self.doctor.pk, [item["id"] for item in directory.data["results"]])

        duplicate = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-invitations/",
            {"doctor": self.doctor.pk},
            format="json",
        )
        self.assertEqual(duplicate.status_code, 409)

        self.authenticate(self.doctor_user)
        accepted = self.client.post(
            f"/api/v1/doctors/invitations/{invitation_id}/respond/",
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200, accepted.data)
        invitation = DoctorHospitalInvitation.objects.get(pk=invitation_id)
        affiliation = DoctorHospitalAffiliation.objects.get(invitation=invitation)
        self.assertEqual(invitation.status, DoctorHospitalInvitation.Status.ACCEPTED)
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.PENDING)
        self.assertNotEqual(affiliation.status, DoctorHospitalAffiliation.Status.APPROVED)

        reused = self.client.post(
            f"/api/v1/doctors/invitations/{invitation_id}/respond/",
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(reused.status_code, 409)

    def test_directory_search_returns_verified_profiles_without_affiliation_assumptions(self):
        self.authenticate(self.hospital_admin)
        response = self.client.get(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-directory/?search=Cardiology"
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([doctor["id"] for doctor in response.data["results"]], [self.doctor.pk])
        self.assertTrue(response.data["results"][0]["credential_verified"])
        self.assertNotIn("registration_number", response.data["results"][0])

    def test_hospital_admin_affiliation_requests_include_scoped_contact_details(self):
        self.doctor_user.phone = "+91 98765 43210"
        self.doctor_user.save(update_fields=["phone"])
        affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.PENDING,
        )
        self.authenticate(self.hospital_admin)

        listing = self.client.get(f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/")
        self.assertEqual(listing.status_code, 200, listing.data)
        self.assertEqual(listing.data["results"][0]["doctor_email"], self.doctor_user.email)
        self.assertEqual(listing.data["results"][0]["doctor_phone"], self.doctor_user.phone)

        detail = self.client.get(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{affiliation.pk}/"
        )
        self.assertEqual(detail.status_code, 200, detail.data)
        self.assertEqual(detail.data["doctor_email"], self.doctor_user.email)
        self.assertEqual(detail.data["doctor_phone"], self.doctor_user.phone)

        other_hospital = Hospital.objects.create(
            name="Unrelated Affiliation Hospital",
            hospital_type="Private",
            address="5 Invite Road",
            city="Chennai",
            state="Tamil Nadu",
            postal_code="600002",
            contact_email="unrelated-affiliation@example.com",
            contact_phone="+91 90000 55555",
            status=Hospital.Status.APPROVED,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{other_hospital.pk}/doctor-requests/").status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                f"/api/v1/hospitals/{other_hospital.pk}/doctor-requests/{affiliation.pk}/"
            ).status_code,
            403,
        )

        self.authenticate(self.platform_admin)
        platform_response = self.client.get(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/"
        )
        self.assertEqual(platform_response.status_code, 200, platform_response.data)
        self.assertNotIn("doctor_email", str(platform_response.data))
        self.assertNotIn("doctor_phone", str(platform_response.data))

    def test_public_doctor_endpoints_do_not_expose_hospital_contact_fields(self):
        self.doctor_user.phone = "+91 98765 43210"
        self.doctor_user.save(update_fields=["phone"])
        DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
            is_active=True,
        )
        HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name=self.doctor.display_name,
            linked_doctor=self.doctor,
        )

        public_paths = (
            f"/api/v1/public/doctors/{self.doctor.pk}/",
            "/api/v1/public/doctors/",
            f"/api/v1/public/doctors/hospital-listings/?hospital={self.hospital.pk}",
        )
        for path in public_paths:
            response = self.client.get(path)
            with self.subTest(path=path):
                self.assertEqual(response.status_code, 200, response.data)
                self.assertNotIn("doctor_email", str(response.data))
                self.assertNotIn("doctor_phone", str(response.data))

    def test_hospital_admin_is_scoped_to_authorized_hospital(self):
        invitation = self.create_invitation()
        other_hospital = Hospital.objects.create(
            name="Unrelated Invitation Hospital",
            hospital_type="Private",
            address="3 Invite Road",
            city="Chennai",
            state="Tamil Nadu",
            postal_code="600001",
            contact_email="unrelated-invite@example.com",
            contact_phone="+91 90000 33333",
            status=Hospital.Status.APPROVED,
        )
        self.authenticate(self.hospital_admin)
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{other_hospital.pk}/doctor-invitations/").status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                f"/api/v1/hospitals/{other_hospital.pk}/doctor-invitations/{invitation.pk}/"
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/hospitals/{other_hospital.pk}/doctor-invitations/{invitation.pk}/cancel/",
                {},
                format="json",
            ).status_code,
            403,
        )

    @patch("apps.doctors.views.send_mail", return_value=1)
    def test_expired_pending_invitation_does_not_block_a_new_invitation(self, send_mail_mock):
        expired = self.create_invitation(expires_at=timezone.now() - timedelta(seconds=1))
        self.authenticate(self.hospital_admin)
        response = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-invitations/",
            {"doctor": self.doctor.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        expired.refresh_from_db()
        self.assertEqual(expired.status, DoctorHospitalInvitation.Status.EXPIRED)
        self.assertNotEqual(response.data["id"], expired.pk)

    def test_inactive_and_unactivated_doctors_cannot_be_invited(self):
        inactive_user, inactive_doctor = self.create_doctor(
            "inactive-invitee@example.com",
            is_active=False,
            activation_required=True,
        )
        unactivated_user, unactivated_doctor = self.create_doctor(
            "unactivated-invitee@example.com",
            activation_required=True,
        )
        self.authenticate(self.hospital_admin)
        for doctor in (inactive_doctor, unactivated_doctor):
            with self.subTest(doctor=doctor.pk):
                response = self.client.post(
                    f"/api/v1/hospitals/{self.hospital.pk}/doctor-invitations/",
                    {"doctor": doctor.pk},
                    format="json",
                )
                self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(DoctorHospitalInvitation.objects.filter(doctor__in=(inactive_doctor, unactivated_doctor)).exists())

    def test_doctors_only_see_and_respond_to_their_own_invitations(self):
        invitation = self.create_invitation()
        other_user, other_doctor = self.create_doctor("other-invitee@example.com")
        other_invitation = self.create_invitation(other_doctor)
        self.authenticate(self.doctor_user)
        inbox = self.client.get("/api/v1/doctors/invitations/")
        self.assertEqual(inbox.status_code, 200, inbox.data)
        self.assertEqual([item["id"] for item in inbox.data["results"]], [invitation.pk])
        self.assertEqual(
            self.client.post(
                f"/api/v1/doctors/invitations/{other_invitation.pk}/respond/",
                {"action": "accept"},
                format="json",
            ).status_code,
            404,
        )

    def test_expired_and_cancelled_invitations_cannot_be_accepted(self):
        expired = self.create_invitation(expires_at=timezone.now() - timedelta(minutes=1))
        cancelled_user, cancelled_doctor = self.create_doctor("cancelled-invitee@example.com")
        cancelled = self.create_invitation(
            doctor=cancelled_doctor,
            status=DoctorHospitalInvitation.Status.CANCELLED,
        )
        self.authenticate(self.doctor_user)
        expired_response = self.client.post(
            f"/api/v1/doctors/invitations/{expired.pk}/respond/",
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(expired_response.status_code, 409)
        expired.refresh_from_db()
        self.assertEqual(expired.status, DoctorHospitalInvitation.Status.EXPIRED)
        self.authenticate(cancelled_user)
        self.assertEqual(
            self.client.post(
                f"/api/v1/doctors/invitations/{cancelled.pk}/respond/",
                {"action": "accept"},
                format="json",
            ).status_code,
            409,
        )
        self.assertFalse(DoctorHospitalAffiliation.objects.filter(invitation__in=(expired, cancelled)).exists())

    @patch("apps.doctors.views.send_mail", return_value=1)
    def test_cancelled_and_rejected_invitations_are_single_use(self, send_mail_mock):
        cancelled = self.create_invitation()
        self.authenticate(self.hospital_admin)
        cancel_response = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-invitations/{cancelled.pk}/cancel/",
            {},
            format="json",
        )
        self.assertEqual(cancel_response.status_code, 200, cancel_response.data)
        self.assertEqual(cancel_response.data["status"], DoctorHospitalInvitation.Status.CANCELLED)
        self.authenticate(self.doctor_user)
        self.assertEqual(
            self.client.post(
                f"/api/v1/doctors/invitations/{cancelled.pk}/respond/",
                {"action": "accept"},
                format="json",
            ).status_code,
            409,
        )

        rejected_user, rejected_doctor = self.create_doctor("rejected-invitee@example.com")
        rejected = self.create_invitation(rejected_doctor)
        self.authenticate(rejected_user)
        response = self.client.post(
            f"/api/v1/doctors/invitations/{rejected.pk}/respond/",
            {"action": "reject", "reason": "Not available."},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], DoctorHospitalInvitation.Status.REJECTED)
        self.assertEqual(
            self.client.post(
                f"/api/v1/doctors/invitations/{rejected.pk}/respond/",
                {"action": "accept"},
                format="json",
            ).status_code,
            409,
        )

    @patch("apps.doctors.views.send_mail", side_effect=RuntimeError("mail unavailable"))
    def test_email_failure_is_explicit_and_does_not_expose_tokens(self, send_mail_mock):
        self.authenticate(self.hospital_admin)
        response = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-invitations/",
            {"doctor": self.doctor.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(response.data["email_notification_sent"])
        self.assertNotIn("token_hash", response.data)
        self.assertTrue(DoctorHospitalInvitation.objects.filter(pk=response.data["id"]).exists())

    def test_accepted_invitation_affiliation_can_be_reviewed_and_doctor_cannot_self_approve(self):
        invitation = self.create_invitation()
        self.authenticate(self.doctor_user)
        accepted = self.client.post(
            f"/api/v1/doctors/invitations/{invitation.pk}/respond/",
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200, accepted.data)
        affiliation = DoctorHospitalAffiliation.objects.get(invitation=invitation)

        self.authenticate(self.doctor_user)
        own_decision = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{affiliation.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(own_decision.status_code, 403)
        affiliation.refresh_from_db()
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.PENDING)

        self.authenticate(self.hospital_admin)
        approved = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-requests/{affiliation.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.data)
        affiliation.refresh_from_db()
        self.assertEqual(affiliation.status, DoctorHospitalAffiliation.Status.APPROVED)
        self.assertEqual(affiliation.reviewed_by_id, self.hospital_admin.pk)

    def test_multiple_hospital_affiliations_and_exact_public_visibility(self):
        second_hospital = Hospital.objects.create(
            name="Second Invitation Hospital",
            hospital_type="Private",
            address="4 Invite Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560001",
            contact_email="second-invite@example.com",
            contact_phone="+91 90000 44444",
            status=Hospital.Status.APPROVED,
        )
        HospitalAdminMembership.objects.create(user=self.hospital_admin, hospital=second_hospital)
        second_invitation = self.create_invitation(hospital=second_hospital)
        first_affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.APPROVED,
            is_active=True,
        )
        second_listing = HospitalDoctorListing.objects.create(
            hospital=second_hospital,
            display_name=self.doctor.display_name,
            linked_doctor=self.doctor,
        )
        unclaimed_listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name="Unclaimed listing",
        )

        self.authenticate(self.doctor_user)
        accepted = self.client.post(
            f"/api/v1/doctors/invitations/{second_invitation.pk}/respond/",
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200, accepted.data)
        second_affiliation = DoctorHospitalAffiliation.objects.get(invitation=second_invitation)
        self.assertEqual(second_affiliation.status, DoctorHospitalAffiliation.Status.PENDING)
        self.assertEqual(DoctorHospitalAffiliation.objects.filter(doctor=self.doctor, is_active=True).count(), 2)

        public_detail = self.client.get(f"/api/v1/public/doctors/{self.doctor.pk}/")
        self.assertEqual(public_detail.status_code, 200, public_detail.data)
        self.assertEqual(
            [item["hospital_id"] for item in public_detail.data["affiliations"]],
            [self.hospital.pk],
        )

        self.assertEqual(
            self.client.get(f"/api/v1/public/doctors/hospital-listings/?hospital={second_hospital.pk}").data["results"],
            [],
        )
        second_affiliation.status = DoctorHospitalAffiliation.Status.APPROVED
        second_affiliation.save(update_fields=["status", "updated_at"])
        public_second = self.client.get(
            f"/api/v1/public/doctors/hospital-listings/?hospital={second_hospital.pk}"
        )
        self.assertEqual(public_second.status_code, 200, public_second.data)
        self.assertEqual([item["id"] for item in public_second.data["results"]], [second_listing.pk])
        self.assertNotIn(unclaimed_listing.pk, [item["id"] for item in public_second.data["results"]])
        first_affiliation.refresh_from_db()

    def test_pending_rejected_and_revoked_affiliations_are_not_public(self):
        listing = HospitalDoctorListing.objects.create(
            hospital=self.hospital,
            display_name=self.doctor.display_name,
            linked_doctor=self.doctor,
        )
        affiliation = DoctorHospitalAffiliation.objects.create(
            doctor=self.doctor,
            hospital=self.hospital,
            status=DoctorHospitalAffiliation.Status.PENDING,
            is_active=True,
        )
        for excluded_status in (
            DoctorHospitalAffiliation.Status.PENDING,
            DoctorHospitalAffiliation.Status.REJECTED,
            DoctorHospitalAffiliation.Status.REVOKED,
        ):
            with self.subTest(status=excluded_status):
                affiliation.status = excluded_status
                affiliation.is_active = excluded_status != DoctorHospitalAffiliation.Status.REVOKED
                affiliation.save(update_fields=["status", "is_active", "updated_at"])
                response = self.client.get(
                    f"/api/v1/public/doctors/hospital-listings/?hospital={self.hospital.pk}"
                )
                self.assertEqual(response.status_code, 200, response.data)
                self.assertNotIn(listing.pk, [item["id"] for item in response.data["results"]])

        affiliation.status = DoctorHospitalAffiliation.Status.APPROVED
        affiliation.is_active = True
        affiliation.save(update_fields=["status", "is_active", "updated_at"])
        visible = self.client.get(f"/api/v1/public/doctors/hospital-listings/?hospital={self.hospital.pk}")
        self.assertIn(listing.pk, [item["id"] for item in visible.data["results"]])

    def test_unverified_doctor_cannot_be_invited_and_cross_hospital_access_is_denied(self):
        self.doctor.verification_status = DoctorProfile.VerificationStatus.PENDING
        self.doctor.save(update_fields=["verification_status"])
        self.authenticate(self.hospital_admin)
        response = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/doctor-invitations/",
            {"doctor": self.doctor.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

        other_hospital = Hospital.objects.create(
            name="Other Invitation Hospital",
            hospital_type="Private",
            address="2 Invite Road",
            city="Mumbai",
            state="Maharashtra",
            postal_code="400001",
            contact_email="other-invite@example.com",
            contact_phone="+91 90000 22222",
            status=Hospital.Status.APPROVED,
        )
        unauthorized = self.client.post(
            f"/api/v1/hospitals/{other_hospital.pk}/doctor-invitations/",
            {"doctor": self.doctor.pk},
            format="json",
        )
        self.assertIn(unauthorized.status_code, (403, 404))
