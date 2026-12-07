from io import BytesIO
import hashlib
import re
from datetime import timedelta

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection, transaction
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient
from unittest.mock import patch

from apps.accounts.models import AccountActivationToken, User
from apps.accounts.roles import grant_role
from apps.hospitals.models import (
    Department,
    Facility,
    Hospital,
    HospitalApplicationDocument,
    HospitalApplicationDocumentAccessEvent,
    HospitalAdminMembership,
    HospitalStatusEvent,
)


class HospitalApiTests(TestCase):
    registration_payload = {
        "name": "  Northstar   Medical Centre ",
        "hospital_type": "Multispeciality",
        "address": "  10 Lake Road ",
        "city": "Pune",
        "state": "Maharashtra",
        "postal_code": "411001",
        "contact_email": " HOSPITAL@EXAMPLE.COM ",
        "contact_phone": "+91 98765 43210",
        "website": "https://northstar.example",
        "registration_number": "HN-2026-001",
        "registration_type": "State Health Authority",
        "authorized_representative": True,
    }

    @staticmethod
    def valid_document():
        buffer = BytesIO()
        Image.new("RGB", (1, 1), color="white").save(buffer, format="PNG")
        return SimpleUploadedFile(
            "hospital-registration.png",
            buffer.getvalue(),
            content_type="image/png",
        )

    def setUp(self):
        self.client = APIClient()
        self.applicant = User.objects.create_user(
            email="applicant@example.com",
            password="Secure-Test-Password-123",
            full_name="Hospital Applicant",
        )
        self.other_user = User.objects.create_user(
            email="other@example.com",
            password="Secure-Test-Password-123",
            full_name="Other Applicant",
        )
        self.superuser = User.objects.create_superuser(
            email="root@example.com",
            password="Secure-Test-Password-123",
            full_name="Root Admin",
        )
        self.platform_admin = User.objects.create_user(
            email="platform@example.com",
            password="Secure-Test-Password-123",
            full_name="Platform Admin",
        )
        grant_role(self.platform_admin, "platform_admin", granted_by=self.superuser)

    def create_hospital(self, **overrides):
        fields = {
            "name": "Harbor Health Hospital",
            "hospital_type": "Private",
            "address": "25 Harbor Road",
            "city": "Mumbai",
            "state": "Maharashtra",
            "postal_code": "400001",
            "contact_email": "harbor@example.com",
            "contact_phone": "+91 98765 43210",
        }
        fields.update(overrides)
        return Hospital.objects.create(**fields)

    def make_member(self, user, hospital, status=HospitalAdminMembership.Status.ACTIVE):
        return HospitalAdminMembership.objects.create(user=user, hospital=hospital, status=status)

    def register(self, user=None, payload=None):
        if user:
            self.client.force_authenticate(user=user)
        payload = dict(payload or self.registration_payload)
        payload.setdefault("registration_document", self.valid_document())
        if not user:
            payload.setdefault("full_name", "Authorized Representative")
            payload.setdefault("email", "hospital-applicant@example.com")
        return self.client.post(
            "/api/v1/hospitals/registration/",
            payload,
            format="multipart",
        )

    def test_authenticated_registration_creates_pending_hospital_and_membership(self):
        response = self.register(self.applicant)
        self.assertEqual(response.status_code, 201, response.data)
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        self.assertEqual(hospital.status, Hospital.Status.PENDING)
        self.assertEqual(hospital.name, "Northstar Medical Centre")
        self.assertEqual(hospital.contact_email, "hospital@example.com")
        self.assertEqual(hospital.registration_number, "HN-2026-001")
        self.assertTrue(
            HospitalAdminMembership.objects.filter(
                user=self.applicant,
                hospital=hospital,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).exists()
        )
        self.assertFalse(self.applicant.role_grants.filter(role="platform_admin", revoked_at__isnull=True).exists())
        self.assertEqual(
            HospitalStatusEvent.objects.filter(hospital=hospital, new_status=Hospital.Status.PENDING).count(),
            1,
        )

    def test_logged_out_registration_creates_account_and_pending_application(self):
        response = self.register()
        self.assertEqual(response.status_code, 201, response.data)
        applicant = User.objects.get(email="hospital-applicant@example.com")
        self.assertTrue(applicant.activation_required)
        self.assertFalse(applicant.is_active)
        self.assertFalse(applicant.has_usable_password())
        self.assertNotIn("password", response.data)
        self.assertNotIn("access", response.data)
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        self.assertEqual(hospital.status, Hospital.Status.PENDING)
        self.assertTrue(
            HospitalAdminMembership.objects.filter(
                user=applicant,
                hospital=hospital,
                status=HospitalAdminMembership.Status.ACTIVE,
            ).exists()
        )
        self.assertEqual(HospitalApplicationDocument.objects.filter(hospital=hospital).count(), 1)

    def test_registration_rejects_duplicate_account(self):
        User.objects.create_user(
            email="hospital-applicant@example.com",
            password="Strong-pass-123",
            full_name="Existing Applicant",
        )
        response = self.register()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(Hospital.objects.count(), 0)

    def test_registration_rejects_invalid_document_content(self):
        response = self.register(
            self.applicant,
            dict(
                self.registration_payload,
                registration_document=SimpleUploadedFile(
                    "not-a-real-image.png",
                    b"not a PNG file",
                    content_type="image/png",
                ),
            ),
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Hospital.objects.count(), 0)

    def test_registration_validates_required_and_formatted_fields(self):
        self.client.force_authenticate(self.applicant)
        response = self.client.post(
            "/api/v1/hospitals/registration/",
            {"name": "Missing details"},
            format="multipart",
        )
        self.assertEqual(response.status_code, 400)
        invalid = dict(self.registration_payload, postal_code="12A", contact_email="not-an-email")
        invalid["registration_document"] = self.valid_document()
        response = self.client.post("/api/v1/hospitals/registration/", invalid, format="multipart")
        self.assertEqual(response.status_code, 400)
        for field, value in (
            ("name", "   "),
            ("city", "   "),
            ("state", "   "),
            ("contact_phone", "----------"),
        ):
            response = self.client.post(
                "/api/v1/hospitals/registration/",
                dict(self.registration_payload, registration_document=self.valid_document(), **{field: value}),
                format="multipart",
            )
            self.assertEqual(response.status_code, 400, (field, response.data))

    def test_registration_rejects_applicant_identity_or_status_overrides(self):
        payload = dict(
            self.registration_payload,
            registration_document=self.valid_document(),
            status="approved",
            applicant_id=self.other_user.pk,
        )
        response = self.register(self.applicant, payload)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Hospital.objects.count(), 0)

    def test_duplicate_registration_number_returns_conflict(self):
        self.create_hospital(registration_number="HN-2026-001")
        response = self.register(self.applicant)
        self.assertEqual(response.status_code, 409, response.data)

    def test_duplicate_application_identity_returns_conflict(self):
        payload = dict(
            self.registration_payload,
            registration_number="HN-2026-NEW",
            registration_document=self.valid_document(),
        )
        self.create_hospital(
            name="Northstar Medical Centre",
            city="Pune",
            contact_email="hospital@example.com",
        )
        response = self.register(self.applicant, payload)
        self.assertEqual(response.status_code, 409)

    def test_applicant_can_list_only_their_own_active_hospital_applications(self):
        own = self.create_hospital()
        own_second = self.create_hospital(
            name="Second Applicant Hospital",
            city="Nagpur",
            contact_email="second@example.com",
            registration_number="HN-SECOND",
        )
        other = self.create_hospital(name="Other Hospital", registration_number="HN-OTHER")
        self.make_member(self.applicant, own)
        self.make_member(self.applicant, own_second)
        self.make_member(self.other_user, other)
        self.client.force_authenticate(self.applicant)
        response = self.client.get("/api/v1/hospitals/my-application/")
        self.assertEqual(response.status_code, 200)
        returned_ids = {row["id"] for row in response.data["results"]}
        self.assertEqual(returned_ids, {own.pk, own_second.pk})

    def test_applicant_status_requires_authentication(self):
        self.assertEqual(
            self.client.get("/api/v1/hospitals/my-application/").status_code,
            401,
        )

    def test_hospital_member_can_read_and_update_profile(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.applicant)
        response = self.client.get(f"/api/v1/hospitals/{hospital.pk}/profile/")
        self.assertEqual(response.status_code, 200)
        response = self.client.patch(
            f"/api/v1/hospitals/{hospital.pk}/profile/",
            {"description": "  Updated   profile ", "city": "  Pune "},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        hospital.refresh_from_db()
        self.assertEqual(hospital.description, "Updated profile")
        self.assertEqual(hospital.city, "Pune")

    def test_hospital_admin_cannot_write_protected_fields(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.applicant)
        response = self.client.patch(
            f"/api/v1/hospitals/{hospital.pk}/profile/",
            {"status": "approved", "reviewed_by": self.applicant.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.APPROVED)

    def test_hospital_admin_cannot_access_another_hospital_profile(self):
        hospital = self.create_hospital()
        self.client.force_authenticate(self.applicant)
        response = self.client.get(f"/api/v1/hospitals/{hospital.pk}/profile/")
        self.assertEqual(response.status_code, 403)
        response = self.client.patch(
            f"/api/v1/hospitals/{hospital.pk}/profile/",
            {"description": "Unauthorized profile change"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        hospital.refresh_from_db()
        self.assertEqual(hospital.description, "")

    def test_revoked_membership_cannot_access_profile_or_application_status(self):
        hospital = self.create_hospital()
        self.make_member(self.applicant, hospital, HospitalAdminMembership.Status.REVOKED)
        self.client.force_authenticate(self.applicant)
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{hospital.pk}/profile/").status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/v1/hospitals/my-application/").data["count"],
            0,
        )

    def test_pending_rejected_and_suspended_profiles_are_not_operationally_accessible(self):
        hospital = self.create_hospital()
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.applicant)
        self.assertEqual(
            self.client.patch(
                f"/api/v1/hospitals/{hospital.pk}/profile/",
                {"description": "Pending update"},
                format="json",
            ).status_code,
            403,
        )
        hospital.status = Hospital.Status.REJECTED
        hospital.save()
        self.assertEqual(
            self.client.patch(
                f"/api/v1/hospitals/{hospital.pk}/profile/",
                {"description": "Forbidden update"},
                format="json",
            ).status_code,
            403,
        )
        hospital.status = Hospital.Status.SUSPENDED
        hospital.save()
        self.assertEqual(
            self.client.patch(
                f"/api/v1/hospitals/{hospital.pk}/profile/",
                {"description": "Forbidden update"},
                format="json",
            ).status_code,
            403,
        )

    def test_profile_validates_coordinates_bed_count_and_registration_number(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.applicant)
        endpoint = f"/api/v1/hospitals/{hospital.pk}/profile/"
        self.assertEqual(
            self.client.patch(endpoint, {"latitude": "45.0"}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.patch(endpoint, {"total_beds": 0}, format="json").status_code,
            400,
        )

    def test_profile_rejects_changes_to_registration_identity(self):
        hospital = self.create_hospital(
            status=Hospital.Status.APPROVED,
            registration_number="HN-IDENTITY-001",
            registration_type="State Health Authority",
        )
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.applicant)
        endpoint = f"/api/v1/hospitals/{hospital.pk}/profile/"

        for field, value in (
            ("registration_number", "HN-IDENTITY-002"),
            ("registration_type", "Different Authority"),
        ):
            with self.subTest(field=field):
                response = self.client.patch(endpoint, {field: value}, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.data["error"]["details"])

        hospital.refresh_from_db()
        self.assertEqual(hospital.registration_number, "HN-IDENTITY-001")
        self.assertEqual(hospital.registration_type, "State Health Authority")

    def test_hospital_activity_is_membership_scoped_and_returns_real_events(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        other_hospital = self.create_hospital(
            name="Other Approved Hospital",
            status=Hospital.Status.APPROVED,
            contact_email="other-hospital@example.com",
        )
        self.make_member(self.applicant, hospital)
        HospitalStatusEvent.objects.create(
            hospital=hospital,
            previous_status=Hospital.Status.PENDING,
            new_status=Hospital.Status.APPROVED,
            reason="Application approved",
        )
        self.client.force_authenticate(self.applicant)

        response = self.client.get(f"/api/v1/hospitals/{hospital.pk}/activity/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["new_status"], Hospital.Status.APPROVED)

        response = self.client.get(f"/api/v1/hospitals/{other_hospital.pk}/activity/")
        self.assertEqual(response.status_code, 403)

    def test_platform_admin_lists_and_filters_applications(self):
        pending = self.create_hospital(name="Pending Hospital")
        approved = self.create_hospital(name="Approved Hospital", status=Hospital.Status.APPROVED)
        self.client.force_authenticate(self.platform_admin)
        response = self.client.get("/api/v1/platform/hospitals/applications/?status=pending")
        self.assertEqual(response.status_code, 200)
        ids = {row["id"] for row in response.data["results"]}
        self.assertEqual(ids, {pending.pk})
        response = self.client.get("/api/v1/platform/hospitals/applications/?search=Approved")
        self.assertEqual({row["id"] for row in response.data["results"]}, {approved.pk})

    def test_platform_hospital_list_supports_created_date_ordering(self):
        older = self.create_hospital(name="Older Hospital")
        newer = self.create_hospital(name="Newer Hospital")
        Hospital.objects.filter(pk=older.pk).update(created_at=timezone.now() - timedelta(days=1))
        Hospital.objects.filter(pk=newer.pk).update(created_at=timezone.now())
        self.client.force_authenticate(self.platform_admin)

        response = self.client.get("/api/v1/platform/hospitals/applications/?ordering=-created_at")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["results"][0]["id"], newer.pk)

        response = self.client.get("/api/v1/platform/hospitals/applications/?ordering=invalid")
        self.assertEqual(response.status_code, 400)

    def test_platform_hospital_list_prefetches_applicant_memberships(self):
        first = self.create_hospital(name="First List Hospital")
        second = self.create_hospital(
            name="Second List Hospital",
            city="Pune",
            contact_email="second-list@example.com",
        )
        self.make_member(self.applicant, first)
        self.make_member(self.other_user, second)
        self.client.force_authenticate(self.platform_admin)
        with CaptureQueriesContext(connection) as captured:
            response = self.client.get("/api/v1/platform/hospitals/applications/")
        self.assertEqual(response.status_code, 200)
        rows = {row["id"]: row for row in response.data["results"]}
        self.assertEqual(rows[first.pk]["applicant_email"], self.applicant.email)
        self.assertEqual(rows[second.pk]["applicant_email"], self.other_user.email)
        membership_queries = [
            query for query in captured
            if "hospitals_hospitaladminmembership" in query["sql"].lower()
        ]
        self.assertEqual(len(membership_queries), 1)

    def test_non_platform_admin_cannot_list_or_review_applications(self):
        hospital = self.create_hospital()
        for user in (self.applicant, self.superuser):
            self.client.force_authenticate(user=user)
            self.assertEqual(self.client.get("/api/v1/platform/hospitals/applications/").status_code, 403)
            self.assertEqual(
                self.client.post(f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/").status_code,
                403,
            )

    def test_private_hospital_documents_are_admin_only_and_access_is_audited(self):
        response = self.register()
        self.assertEqual(response.status_code, 201, response.data)
        hospital_id = response.data["hospital_id"]
        document = HospitalApplicationDocument.objects.get(hospital_id=hospital_id)
        endpoint = f"/api/v1/platform/hospitals/applications/{hospital_id}/documents/{document.pk}/"

        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(endpoint).status_code, 401)
        self.client.force_authenticate(self.applicant)
        self.assertEqual(self.client.get(endpoint).status_code, 403)
        self.assertEqual(HospitalApplicationDocumentAccessEvent.objects.count(), 0)

        self.client.force_authenticate(self.platform_admin)
        downloaded = self.client.get(endpoint)
        self.assertEqual(downloaded.status_code, 200)
        self.assertEqual(downloaded["Cache-Control"], "private, no-store")
        self.assertEqual(HospitalApplicationDocumentAccessEvent.objects.count(), 1)

    def test_platform_admin_can_request_information_and_applicant_can_resubmit(self):
        hospital = self.create_hospital()
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.platform_admin)
        request_info = self.client.post(
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/request-information/",
            {"reason": "Please provide a current registration certificate."},
            format="json",
        )
        self.assertEqual(request_info.status_code, 200, request_info.data)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.NEEDS_INFORMATION)

        self.client.force_authenticate(self.applicant)
        response = self.client.post(
            f"/api/v1/hospitals/{hospital.pk}/application-response/",
            {"response": "The certificate is current and attached."},
            format="multipart",
        )
        self.assertEqual(response.status_code, 200, response.data)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.RESUBMITTED)
        self.assertTrue(
            hospital.status_events.filter(
                new_status=Hospital.Status.RESUBMITTED,
                actor=self.applicant,
            ).exists()
        )

    def test_pending_hospital_cannot_use_operational_management_api(self):
        hospital = self.create_hospital()
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.applicant)
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{hospital.pk}/profile/").status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{hospital.pk}/departments/").status_code,
            403,
        )
        hospital.status = Hospital.Status.APPROVED
        hospital.save()
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{hospital.pk}/departments/").status_code,
            200,
        )

    def test_platform_admin_approves_only_pending_hospital(self):
        hospital = self.create_hospital()
        membership = self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.platform_admin)
        response = self.client.post(f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/", {}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        hospital.refresh_from_db()
        membership.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.APPROVED)
        self.assertEqual(hospital.reviewed_by, self.platform_admin)
        self.assertIsNotNone(hospital.reviewed_at)
        self.assertEqual(membership.status, HospitalAdminMembership.Status.ACTIVE)

    def test_hospital_approval_activates_intended_admin_with_one_email(self):
        response = self.register()
        self.assertEqual(response.status_code, 201, response.data)
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        applicant = User.objects.get(email="hospital-applicant@example.com")
        self.assertTrue(applicant.activation_required)
        self.assertFalse(applicant.is_active)

        before_login = self.client.post(
            "/api/v1/auth/token/",
            {"email": applicant.email, "password": "Never-created-password"},
            format="json",
        )
        self.assertEqual(before_login.status_code, 400)

        self.client.force_authenticate(self.platform_admin)
        with self.captureOnCommitCallbacks(execute=True):
            approved = self.client.post(
                f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
                {},
                format="json",
            )
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertNotIn("token", approved.data)
        self.assertEqual(len(mail.outbox), 1)
        repeated_approval = self.client.post(
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(repeated_approval.status_code, 409)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [applicant.email])
        self.assertNotEqual(mail.outbox[0].to, [hospital.contact_email])
        match = re.search(r"/activate-account/([^\s]+)", mail.outbox[0].body)
        self.assertIsNotNone(match)
        raw_token = match.group(1)
        activation = AccountActivationToken.objects.get(
            user=applicant,
            purpose=AccountActivationToken.Purpose.HOSPITAL,
        )
        self.assertEqual(activation.hospital_id, hospital.pk)
        self.assertEqual(
            activation.hospital_membership_id,
            HospitalAdminMembership.objects.get(user=applicant, hospital=hospital).pk,
        )
        self.assertEqual(activation.token_hash, hashlib.sha256(raw_token.encode()).hexdigest())

        confirmed = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": raw_token,
                "new_password": "Activated-hospital-123",
                "confirm_password": "Activated-hospital-123",
            },
            format="json",
        )
        self.assertEqual(confirmed.status_code, 200, confirmed.data)
        applicant.refresh_from_db()
        self.assertTrue(applicant.is_active)
        self.assertFalse(applicant.activation_required)
        self.assertTrue(applicant.check_password("Activated-hospital-123"))

    def test_hospital_approval_does_not_guess_between_unactivated_administrators(self):
        response = self.register()
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        applicant = User.objects.get(email="hospital-applicant@example.com")
        additional_admin = User.objects.create_user(
            email="additional-hospital-admin@example.com",
            password="Unused-pass-123",
            full_name="Additional Hospital Admin",
            is_active=False,
            activation_required=True,
        )
        self.make_member(additional_admin, hospital)
        self.client.force_authenticate(self.platform_admin)

        approved = self.client.post(
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
            {},
            format="json",
        )

        self.assertEqual(approved.status_code, 409)
        self.assertEqual(len(mail.outbox), 0)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.PENDING)
        self.assertFalse(AccountActivationToken.objects.filter(user=applicant).exists())
        self.assertFalse(AccountActivationToken.objects.filter(user=additional_admin).exists())

    def test_hospital_activation_resend_replaces_token_and_enforces_cooldown(self):
        response = self.register()
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        applicant = User.objects.get(email="hospital-applicant@example.com")
        self.client.force_authenticate(self.platform_admin)
        with self.captureOnCommitCallbacks(execute=True):
            approved = self.client.post(
                f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
                {},
                format="json",
            )
        self.assertEqual(approved.status_code, 200, approved.data)
        first_email = mail.outbox[0]
        first_raw_token = re.search(r"/activate-account/([^\s]+)", first_email.body).group(1)
        first_token = AccountActivationToken.objects.get(
            user=applicant,
            purpose=AccountActivationToken.Purpose.HOSPITAL,
            revoked_at__isnull=True,
        )
        resend_url = (
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/"
            f"administrators/{applicant.pk}/activation/resend/"
        )
        cooldown = self.client.post(resend_url, {}, format="json")
        self.assertEqual(cooldown.status_code, 429)
        self.assertEqual(len(mail.outbox), 1)

        first_token.created_at = timezone.now() - timedelta(seconds=301)
        first_token.save(update_fields=["created_at"])
        with self.captureOnCommitCallbacks(execute=True):
            resent = self.client.post(resend_url, {}, format="json")
        self.assertEqual(resent.status_code, 200, resent.data)
        self.assertNotIn("token", resent.data)
        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(mail.outbox[1].to, [applicant.email])
        first_token.refresh_from_db()
        self.assertIsNotNone(first_token.revoked_at)
        second_raw_token = re.search(r"/activate-account/([^\s]+)", mail.outbox[1].body).group(1)
        old_confirmation = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": first_raw_token,
                "new_password": "Activated-hospital-123",
                "confirm_password": "Activated-hospital-123",
            },
            format="json",
        )
        self.assertEqual(old_confirmation.status_code, 400)
        new_confirmation = self.client.post(
            "/api/v1/auth/activate/confirm/",
            {
                "token": second_raw_token,
                "new_password": "Activated-hospital-123",
                "confirm_password": "Activated-hospital-123",
            },
            format="json",
        )
        self.assertEqual(new_confirmation.status_code, 200, new_confirmation.data)
        applicant.refresh_from_db()
        self.assertTrue(applicant.is_active)

    def test_only_platform_admin_can_resend_hospital_activation(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        target_admin = User.objects.create_user(
            email="resend-target-admin@example.com",
            password="Test-pass-123",
            full_name="Resend Target Admin",
            is_active=False,
            activation_required=True,
        )
        self.make_member(target_admin, hospital)
        other_hospital = self.create_hospital(
            name="Other Resend Hospital",
            contact_email="other-resend-hospital@example.com",
            status=Hospital.Status.APPROVED,
        )
        hospital_admin = User.objects.create_user(
            email="resend-hospital-admin-actor@example.com",
            password="Test-pass-123",
            full_name="Resend Hospital Admin Actor",
        )
        self.make_member(hospital_admin, other_hospital)
        doctor = User.objects.create_user(
            email="resend-doctor-actor@example.com",
            password="Test-pass-123",
            full_name="Resend Doctor Actor",
        )
        grant_role(doctor, "doctor", granted_by=self.superuser)
        patient = User.objects.create_user(
            email="resend-patient-actor@example.com",
            password="Test-pass-123",
            full_name="Resend Patient Actor",
        )
        grant_role(patient, "patient")
        endpoint = (
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/"
            f"administrators/{target_admin.pk}/activation/resend/"
        )

        for user, expected_status in (
            (None, 401),
            (patient, 403),
            (doctor, 403),
            (hospital_admin, 403),
        ):
            self.client.force_authenticate(user=user)
            response = self.client.post(endpoint, {}, format="json")
            self.assertEqual(response.status_code, expected_status)
        self.assertEqual(len(mail.outbox), 0)

        self.client.force_authenticate(user=self.platform_admin)
        with self.captureOnCommitCallbacks(execute=True):
            resent = self.client.post(endpoint, {}, format="json")
        self.assertEqual(resent.status_code, 200, resent.data)
        self.assertEqual(mail.outbox[0].to, [target_admin.email])

    def test_hospital_activation_resend_rejects_rejected_and_activated_accounts(self):
        rejected_hospital = self.create_hospital(
            name="Rejected Resend Hospital",
            contact_email="rejected-resend-hospital@example.com",
            status=Hospital.Status.REJECTED,
        )
        rejected_admin = User.objects.create_user(
            email="rejected-resend-admin@example.com",
            password="Test-pass-123",
            full_name="Rejected Resend Admin",
            is_active=False,
            activation_required=True,
        )
        self.make_member(rejected_admin, rejected_hospital)

        pending_hospital = self.create_hospital(
            name="Pending Resend Hospital",
            contact_email="pending-resend-hospital@example.com",
            status=Hospital.Status.PENDING,
        )
        pending_admin = User.objects.create_user(
            email="pending-resend-admin@example.com",
            password="Test-pass-123",
            full_name="Pending Resend Admin",
            is_active=False,
            activation_required=True,
        )
        self.make_member(pending_admin, pending_hospital)

        response = self.register()
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        applicant = User.objects.get(email="hospital-applicant@example.com")
        self.client.force_authenticate(user=self.platform_admin)
        with self.captureOnCommitCallbacks(execute=True):
            approval = self.client.post(
                f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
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
                "new_password": "Activated-hospital-123",
                "confirm_password": "Activated-hospital-123",
            },
            format="json",
        )
        self.assertEqual(confirmation.status_code, 200, confirmation.data)
        mail.outbox.clear()

        rejected_resend = self.client.post(
            f"/api/v1/platform/hospitals/applications/{rejected_hospital.pk}/"
            f"administrators/{rejected_admin.pk}/activation/resend/",
            {},
            format="json",
        )
        pending_resend = self.client.post(
            f"/api/v1/platform/hospitals/applications/{pending_hospital.pk}/"
            f"administrators/{pending_admin.pk}/activation/resend/",
            {},
            format="json",
        )
        activated_resend = self.client.post(
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/"
            f"administrators/{applicant.pk}/activation/resend/",
            {},
            format="json",
        )
        self.assertEqual(rejected_resend.status_code, 409)
        self.assertEqual(pending_resend.status_code, 409)
        self.assertEqual(activated_resend.status_code, 409)
        self.assertEqual(len(mail.outbox), 0)

    def test_activated_hospital_admin_can_log_in_and_only_access_its_hospital(self):
        response = self.register()
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        applicant = User.objects.get(email="hospital-applicant@example.com")
        other_hospital = self.create_hospital(
            name="Unrelated Approved Hospital",
            contact_email="unrelated-approved-hospital@example.com",
            status=Hospital.Status.APPROVED,
        )
        self.client.force_authenticate(user=self.platform_admin)
        with self.captureOnCommitCallbacks(execute=True):
            approval = self.client.post(
                f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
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
                "new_password": "Activated-hospital-123",
                "confirm_password": "Activated-hospital-123",
            },
            format="json",
        )
        self.assertEqual(confirmation.status_code, 200, confirmation.data)

        login = self.client.post(
            "/api/v1/auth/token/",
            {
                "email": applicant.email,
                "password": "Activated-hospital-123",
            },
            format="json",
        )
        self.assertEqual(login.status_code, 200, login.data)
        self.client.force_authenticate(user=None)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {login.data['access']}"
        )
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{hospital.pk}/profile/").status_code,
            200,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/hospitals/{other_hospital.pk}/profile/").status_code,
            403,
        )
        self.assertEqual(self.client.get("/api/v1/doctors/me/").status_code, 403)
        self.assertEqual(
            self.client.get("/api/v1/platform/hospitals/applications/").status_code,
            403,
        )

    def test_hospital_email_failure_revokes_token_and_allows_safe_retry(self):
        response = self.register()
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        applicant = User.objects.get(email="hospital-applicant@example.com")
        self.client.force_authenticate(self.platform_admin)
        with patch("apps.accounts.activation.send_mail", side_effect=RuntimeError("mail unavailable")):
            with self.captureOnCommitCallbacks(execute=True):
                approved = self.client.post(
                    f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
                    {},
                    format="json",
                )
        self.assertEqual(approved.status_code, 200, approved.data)
        activation = AccountActivationToken.objects.get(user=applicant)
        self.assertIsNotNone(activation.revoked_at)
        applicant.refresh_from_db()
        self.assertFalse(applicant.is_active)
        self.assertTrue(applicant.activation_required)
        activation.created_at = timezone.now() - timedelta(seconds=301)
        activation.save(update_fields=["created_at"])
        with self.captureOnCommitCallbacks(execute=True):
            retry = self.client.post(
                f"/api/v1/platform/hospitals/applications/{hospital.pk}/"
                f"administrators/{applicant.pk}/activation/resend/",
                {},
                format="json",
            )
        self.assertEqual(retry.status_code, 200, retry.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [applicant.email])

    def test_hospital_approval_rollback_does_not_send_activation_email(self):
        response = self.register()
        hospital = Hospital.objects.get(pk=response.data["hospital_id"])
        self.client.force_authenticate(self.platform_admin)

        with self.assertRaises(RuntimeError):
            with transaction.atomic():
                approved = self.client.post(
                    f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
                    {},
                    format="json",
                )
                self.assertEqual(approved.status_code, 200, approved.data)
                raise RuntimeError("roll back approval")

        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.PENDING)
        self.assertEqual(len(mail.outbox), 0)
        self.assertFalse(AccountActivationToken.objects.exists())

    def test_hospital_member_cannot_review_own_hospital_even_with_platform_role(self):
        hospital = self.create_hospital()
        self.make_member(self.platform_admin, hospital)
        self.client.force_authenticate(self.platform_admin)
        response = self.client.post(
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
            {},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.PENDING)

    def test_invalid_approval_transition_returns_conflict(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        self.client.force_authenticate(self.platform_admin)
        response = self.client.post(f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/", {}, format="json")
        self.assertEqual(response.status_code, 409)

    def test_platform_admin_rejects_with_reason_and_applicant_can_view_reason(self):
        hospital = self.create_hospital()
        self.make_member(self.applicant, hospital)
        self.client.force_authenticate(self.platform_admin)
        response = self.client.post(
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/reject/",
            {"reason": "Registration document needs correction."},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.REJECTED)
        self.client.force_authenticate(self.applicant)
        application = self.client.get("/api/v1/hospitals/my-application/")
        self.assertEqual(application.data["results"][0]["rejection_reason"], "Registration document needs correction.")

    def test_rejection_requires_nonblank_reason(self):
        hospital = self.create_hospital()
        self.client.force_authenticate(self.platform_admin)
        response = self.client.post(
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/reject/",
            {"reason": "   "},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.PENDING)

    def test_suspend_and_reinstate_follow_valid_transitions(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        self.client.force_authenticate(self.platform_admin)
        suspend = self.client.post(
            f"/api/v1/platform/hospitals/{hospital.pk}/suspend/",
            {"reason": "Verification has expired."},
            format="json",
        )
        self.assertEqual(suspend.status_code, 200, suspend.data)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.SUSPENDED)
        self.assertEqual(hospital.suspension_reason, "Verification has expired.")
        reinstate = self.client.post(
            f"/api/v1/platform/hospitals/{hospital.pk}/reinstate/",
            {"reason": "Updated verification received."},
            format="json",
        )
        self.assertEqual(reinstate.status_code, 200, reinstate.data)
        hospital.refresh_from_db()
        self.assertEqual(hospital.status, Hospital.Status.APPROVED)
        self.assertEqual(hospital.suspension_reason, "")
        self.assertEqual(hospital.status_events.count(), 2)

    def test_non_platform_admin_cannot_reject_suspend_or_reinstate(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        self.client.force_authenticate(self.applicant)
        paths = (
            f"/api/v1/platform/hospitals/applications/{hospital.pk}/reject/",
            f"/api/v1/platform/hospitals/{hospital.pk}/suspend/",
            f"/api/v1/platform/hospitals/{hospital.pk}/reinstate/",
        )
        for endpoint in paths:
            self.assertEqual(self.client.post(endpoint, {"reason": "No."}, format="json").status_code, 403)

    def test_patient_doctor_and_hospital_admin_cannot_access_platform_hospital_apis(self):
        hospital = self.create_hospital()
        patient = self.applicant
        grant_role(patient, "patient")

        doctor = User.objects.create_user(
            email="doctor-role@example.com",
            password="Strong-pass-123",
            full_name="Doctor Role",
        )
        grant_role(doctor, "doctor", granted_by=self.superuser)

        hospital_admin = User.objects.create_user(
            email="hospital-admin-role@example.com",
            password="Strong-pass-123",
            full_name="Hospital Admin Role",
        )
        self.make_member(hospital_admin, hospital)

        for user in (patient, doctor, hospital_admin):
            self.client.force_authenticate(user=user)
            self.assertEqual(
                self.client.get("/api/v1/platform/hospitals/applications/").status_code,
                403,
                user.email,
            )
            self.assertEqual(
                self.client.post(
                    f"/api/v1/platform/hospitals/applications/{hospital.pk}/approve/",
                    {},
                    format="json",
                ).status_code,
                403,
                user.email,
            )

    def test_patient_registration_cannot_assign_platform_admin_role(self):
        response = self.client.post(
            "/api/v1/auth/register/patient/",
            {
                "full_name": "Public Registration",
                "email": "public-registration@example.com",
                "password": "Strong-pass-123",
                "role": "platform_admin",
                "is_superuser": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["user"]["roles"], ["patient"])
        user = User.objects.get(email="public-registration@example.com")
        self.assertFalse(user.is_superuser)

    def test_public_list_supports_search_city_type_department_and_facility_filters(self):
        hospital = self.create_hospital(
            status=Hospital.Status.APPROVED,
            name="City Heart Centre",
            city="Delhi",
            hospital_type="Specialty",
        )
        cardiology = Department.objects.create(hospital=hospital, name="Cardiology")
        Department.objects.create(hospital=hospital, name="Dermatology")
        Facility.objects.create(
            hospital=hospital,
            name="Diagnostic Imaging",
            availability=Facility.Availability.AVAILABLE,
        )

        other = self.create_hospital(
            status=Hospital.Status.APPROVED,
            name="Other Care",
            city="Mumbai",
            hospital_type="Private",
        )
        Department.objects.create(hospital=hospital, name="Neurology")
        Department.objects.create(hospital=other, name="Pediatrics")

        filters = (
            ("?search=Heart", {hospital.pk}),
            ("?q=Delhi", {hospital.pk}),
            ("?city=Delhi", {hospital.pk}),
            ("?type=Specialty", {hospital.pk}),
            ("?department=cardiology", {hospital.pk}),
            ("?department=cardio", set()),
            ("?department=dermatology", {hospital.pk}),
            (f"?department={cardiology.pk}", {hospital.pk}),
            ("?department=orthopedics", set()),
            ("?department=general-medicine", set()),
            ("?facility=diagnostic-imaging", {hospital.pk}),
        )
        for query, expected in filters:
            response = self.client.get(f"/api/v1/hospitals/{query}")
            self.assertEqual(response.status_code, 200)
            returned = {row["id"] for row in response.data["results"]}
            self.assertEqual(returned, expected)

    def test_public_department_discovery_aggregates_eligible_hospitals(self):
        first = self.create_hospital(
            name="Approved A",
            status=Hospital.Status.APPROVED,
        )
        second = self.create_hospital(
            name="Approved B",
            contact_email="approved-b@example.com",
            status=Hospital.Status.APPROVED,
        )
        pending = self.create_hospital(
            name="Pending Department Hospital",
            contact_email="pending-department@example.com",
            status=Hospital.Status.PENDING,
        )
        suspended = self.create_hospital(
            name="Suspended Department Hospital",
            contact_email="suspended-department@example.com",
            status=Hospital.Status.SUSPENDED,
        )

        Department.objects.create(hospital=first, name="Cardiology")
        Department.objects.create(hospital=first, name="  cardiology  ")
        Department.objects.create(hospital=second, name="CARDIOLOGY")
        Department.objects.create(hospital=first, name="Neurology")
        Department.objects.create(hospital=first, name="Inactive Department", is_active=False)
        Department.objects.create(hospital=pending, name="Cardiology")
        Department.objects.create(hospital=suspended, name="Orthopedics")

        response = self.client.get("/api/v1/hospitals/public/departments/")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(
            response.data["results"],
            [
                {"name": "Cardiology", "slug": "cardiology", "hospital_count": 2},
                {"name": "Neurology", "slug": "neurology", "hospital_count": 1},
            ],
        )
        for field in ("hospital_id", "contact_email", "status", "reviewed_by", "rejection_reason"):
            self.assertNotIn(field, response.data["results"][0])

    def test_public_department_discovery_returns_empty_for_no_eligible_departments(self):
        pending = self.create_hospital(
            name="Pending Only",
            status=Hospital.Status.PENDING,
        )
        Department.objects.create(hospital=pending, name="Only Pending Department")

        response = self.client.get("/api/v1/hospitals/public/departments/")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["count"], 0)
        self.assertEqual(response.data["results"], [])

    def test_public_hospital_search_combines_filters_orders_and_paginates(self):
        matching = self.create_hospital(
            name="A Heart Centre",
            city="Delhi",
            hospital_type="Specialty",
            status=Hospital.Status.APPROVED,
        )
        department = Department.objects.create(hospital=matching, name="Cardiology")
        Facility.objects.create(
            hospital=matching,
            name="Diagnostic Imaging",
            availability=Facility.Availability.AVAILABLE,
        )
        other = self.create_hospital(
            name="B Heart Centre",
            city="Delhi",
            hospital_type="Specialty",
            status=Hospital.Status.APPROVED,
        )
        Department.objects.create(hospital=other, name="Cardiology")
        Facility.objects.create(
            hospital=other,
            name="Diagnostic Imaging",
            availability=Facility.Availability.UNAVAILABLE,
        )
        self.create_hospital(
            name="C Heart Centre",
            city="Mumbai",
            hospital_type="Private",
            status=Hospital.Status.APPROVED,
        )

        combined = self.client.get(
            "/api/v1/hospitals/",
            {
                "q": "Heart",
                "city": "Delhi",
                "type": ["Specialty"],
                "department": [department.pk],
                "facility": "diagnostic-imaging",
            },
        )
        self.assertEqual(combined.status_code, 200, combined.data)
        self.assertEqual([row["id"] for row in combined.data["results"]], [matching.pk])

        page_one = self.client.get(
            "/api/v1/hospitals/",
            {"page_size": 1, "ordering": "name"},
        )
        self.assertEqual(page_one.status_code, 200, page_one.data)
        self.assertEqual(page_one.data["count"], 3)
        self.assertEqual(page_one.data["results"][0]["id"], matching.pk)
        self.assertIsNotNone(page_one.data["next"])
        page_two = self.client.get(
            "/api/v1/hospitals/",
            {"page_size": 1, "ordering": "name", "page": 2},
        )
        self.assertEqual(page_two.status_code, 200, page_two.data)
        self.assertEqual(page_two.data["results"][0]["id"], other.pk)
        self.assertIsNotNone(page_two.data["previous"])
        reverse = self.client.get("/api/v1/hospitals/", {"ordering": "-name", "page_size": 1})
        self.assertEqual(reverse.data["results"][0]["name"], "C Heart Centre")

    def test_public_hospital_type_filter_normalizes_multi_word_values_and_legacy_urls(self):
        public = self.create_hospital(
            name="Public Heart Centre",
            city="Delhi",
            hospital_type="Public Hospital",
            status=Hospital.Status.APPROVED,
        )
        department = Department.objects.create(hospital=public, name="Cardiology")
        Facility.objects.create(
            hospital=public,
            name="Diagnostic Imaging",
            availability=Facility.Availability.AVAILABLE,
        )
        self.create_hospital(
            name="Private Heart Centre",
            city="Delhi",
            hospital_type="Private Hospital",
            status=Hospital.Status.APPROVED,
        )

        for type_value in ("  pUbLiC   hOsPiTaL  ", "public-hospital"):
            response = self.client.get(
                "/api/v1/hospitals/",
                {
                    "type": type_value,
                    "city": "Delhi",
                    "department": department.pk,
                    "facility": "diagnostic-imaging",
                },
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual([row["id"] for row in response.data["results"]], [public.pk])

        unknown = self.client.get("/api/v1/hospitals/", {"type": "unknown hospital"})
        self.assertEqual(unknown.status_code, 200, unknown.data)
        self.assertEqual(unknown.data["results"], [])

    def test_public_hospital_filter_options_are_anonymous_distinct_and_eligible_only(self):
        first = self.create_hospital(
            name="Public Option Hospital One",
            hospital_type="Public  Hospital",
            status=Hospital.Status.APPROVED,
        )
        second = self.create_hospital(
            name="Public Option Hospital Two",
            hospital_type="public hospital",
            status=Hospital.Status.APPROVED,
        )
        third = self.create_hospital(
            name="Private Option Hospital",
            hospital_type="Private  Hospital",
            status=Hospital.Status.APPROVED,
        )
        pending = self.create_hospital(
            name="Pending Option Hospital",
            hospital_type="Private Hospital",
            status=Hospital.Status.PENDING,
        )
        Facility.objects.create(hospital=first, name="Diagnostic Imaging")
        Facility.objects.create(hospital=second, name="diagnostic imaging")
        Facility.objects.create(hospital=third, name="Emergency")
        Facility.objects.create(
            hospital=first,
            name="Inactive Facility",
            is_active=False,
        )
        Facility.objects.create(
            hospital=first,
            name="Unavailable Facility",
            availability=Facility.Availability.UNAVAILABLE,
        )
        Facility.objects.create(hospital=pending, name="Private Facility")

        response = self.client.get("/api/v1/hospitals/public/filter-options/")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(
            response.data,
            {
                "types": ["Private Hospital", "Public Hospital"],
                "facilities": ["Diagnostic Imaging", "Emergency"],
            },
        )
        empty_search = self.client.get(
            "/api/v1/hospitals/",
            {"city": "No matching city", "type": "No matching type"},
        )
        self.assertEqual(empty_search.status_code, 200, empty_search.data)
        self.assertEqual(empty_search.data["results"], [])
        self.assertEqual(
            self.client.get("/api/v1/hospitals/public/filter-options/").data,
            response.data,
        )

    def test_public_list_returns_no_private_status_field(self):
        hospital = self.create_hospital(status=Hospital.Status.APPROVED)
        response = self.client.get("/api/v1/hospitals/")
        row = next(item for item in response.data["results"] if item["id"] == hospital.pk)
        self.assertNotIn("status", row)
        self.assertNotIn("reviewed_by", row)
        self.assertNotIn("rejection_reason", row)

    def test_public_list_and_detail_only_include_approved_hospitals(self):
        approved = self.create_hospital(status=Hospital.Status.APPROVED)
        pending = self.create_hospital(name="Pending Public Test")
        rejected = self.create_hospital(name="Rejected Public Test", status=Hospital.Status.REJECTED)
        suspended = self.create_hospital(name="Suspended Public Test", status=Hospital.Status.SUSPENDED)
        response = self.client.get("/api/v1/hospitals/")
        self.assertEqual(response.status_code, 200)
        returned_ids = {row["id"] for row in response.data["results"]}
        self.assertEqual(returned_ids, {approved.pk})
        for hidden in (pending, rejected, suspended):
            self.assertEqual(self.client.get(f"/api/v1/hospitals/{hidden.pk}/").status_code, 404)

    def test_reinstated_hospital_is_public_again(self):
        hospital = self.create_hospital(status=Hospital.Status.SUSPENDED)
        self.client.force_authenticate(self.platform_admin)
        response = self.client.post(
            f"/api/v1/platform/hospitals/{hospital.pk}/reinstate/",
            {"reason": "Reinstated after review."},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.client.force_authenticate(user=None)
        public_response = self.client.get(f"/api/v1/hospitals/{hospital.pk}/")
        self.assertEqual(public_response.status_code, 200)
