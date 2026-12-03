
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from django.core.signals import request_finished
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import close_old_connections
from django.test import TestCase
from PIL import Image
from pypdf import PdfWriter
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.roles import grant_role
from apps.doctors.models import (
    DoctorProfile,
    DoctorVerificationDocument,
    DoctorVerificationDocumentAccessEvent,
)
from apps.hospitals.models import Hospital, HospitalAdminMembership


class ProfessionalVerificationTests(TestCase):
    registration_url = "/api/v1/auth/register/doctor/"
    submit_url = "/api/v1/doctors/me/verification/"
    documents_url = "/api/v1/doctors/me/verification/documents/"

    def setUp(self):
        self.client = APIClient()
        self.storage_directory = TemporaryDirectory(
            prefix="healthnav-private-verification-"
        )
        DoctorVerificationDocument._meta.get_field(
            "file"
        ).storage.location = self.storage_directory.name

        self.platform_admin = User.objects.create_superuser(
            email="verification-reviewer@example.com",
            password="Secure-Test-Password-123!",
            full_name="Verification Reviewer",
        )
        grant_role(
            self.platform_admin,
            "platform_admin",
            granted_by=self.platform_admin,
        )

        self.doctor_user = self.register_doctor(
            "verification-doctor@example.com"
        )
        self.doctor = DoctorProfile.objects.get(user=self.doctor_user)

        self.patient = User.objects.create_user(
            email="verification-patient@example.com",
            password="Secure-Test-Password-123!",
            full_name="Test Patient",
        )
        grant_role(
            self.patient,
            "patient",
            granted_by=self.platform_admin,
        )

        self.hospital_admin = User.objects.create_user(
            email="verification-hospital-admin@example.com",
            password="Secure-Test-Password-123!",
            full_name="Test Hospital Admin",
        )

        hospital = Hospital.objects.create(
            name="Verification Test Hospital",
            hospital_type="Private",
            address="10 Test Road",
            city="Pune",
            state="Maharashtra",
            postal_code="411001",
            contact_email="verification-hospital@example.com",
            contact_phone="+91 90000 00000",
            status=Hospital.Status.APPROVED,
        )

        HospitalAdminMembership.objects.create(
            user=self.hospital_admin,
            hospital=hospital,
        )

    def tearDown(self):
        self.storage_directory.cleanup()
        super().tearDown()

    def register_doctor(self, email):
        response = self.client.post(
            self.registration_url,
            {
                "full_name": "Test Healthcare Professional",
                "email": email,
                "password": "Secure-Test-Password-123!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return User.objects.get(email=email)

    def credentials(self, category="modern_medicine"):
        return {
            "professional_category": category,
            "display_name": "Test Healthcare Professional",
            "qualifications": "BSc professional qualification",
            "specialization": "",
            "registration_number": "REG-TEST-123",
            "issuing_council": "Appropriate State Professional Council",
            "registration_date": "2020-06-15",
        }

    def pdf_file(self, name="registration.pdf"):
        writer = PdfWriter()
        writer.add_blank_page(width=100, height=100)
        stream = BytesIO()
        writer.write(stream)

        return SimpleUploadedFile(
            name,
            stream.getvalue(),
            content_type="application/pdf",
        )

    def png_file(self, name="qualification.png"):
        stream = BytesIO()
        Image.new("RGB", (4, 4), color="white").save(
            stream,
            format="PNG",
        )

        return SimpleUploadedFile(
            name,
            stream.getvalue(),
            content_type="image/png",
        )

    def test_registration_is_unsubmitted_until_professional_credentials_are_submitted(self):
        self.assertEqual(
            self.doctor.verification_status,
            DoctorProfile.VerificationStatus.NOT_SUBMITTED,
        )
        self.assertFalse(self.doctor.registration_number)
        self.assertFalse(self.doctor.professional_category)

        self.client.force_authenticate(user=self.doctor_user)

        submitted = self.client.post(
            self.submit_url,
            self.credentials("nursing"),
            format="json",
        )

        self.assertEqual(submitted.status_code, 200, submitted.data)
        self.assertEqual(submitted.data["verification_status"], "pending")
        self.assertEqual(submitted.data["professional_category"], "nursing")

    def test_missing_fields_and_invalid_categories_are_rejected(self):
        self.client.force_authenticate(user=self.doctor_user)

        missing = self.client.post(
            self.submit_url,
            {"professional_category": "dentistry"},
            format="json",
        )

        self.assertEqual(missing.status_code, 400)
        self.assertIn("qualifications", missing.data["error"]["details"])

        invalid_category = self.client.post(
            self.submit_url,
            dict(
                self.credentials(),
                professional_category="unrecognized",
            ),
            format="json",
        )

        self.assertEqual(invalid_category.status_code, 400)

    def test_credentials_cannot_be_changed_through_general_profile_update(self):
        self.client.force_authenticate(user=self.doctor_user)

        response = self.client.patch(
            "/api/v1/doctors/me/",
            {
                "qualifications": "Altered qualification",
                "verification_status": "approved",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.doctor.refresh_from_db()
        self.assertEqual(self.doctor.verification_status, "not_submitted")

    def test_request_information_resubmission_and_approval_are_audited(self):
        self.client.force_authenticate(user=self.doctor_user)

        first_submission = self.client.post(
            self.submit_url,
            self.credentials("dentistry"),
            format="json",
        )

        self.assertEqual(first_submission.status_code, 200, first_submission.data)

        self.client.force_authenticate(user=self.platform_admin)

        application_url = (
            f"/api/v1/platform/doctors/registrations/{self.doctor.pk}"
        )

        requested = self.client.post(
            f"{application_url}/request-information/",
            {
                "reason": (
                    "Please provide a clearer registration council reference."
                )
            },
            format="json",
        )

        self.assertEqual(requested.status_code, 200, requested.data)

        self.client.force_authenticate(user=self.doctor_user)

        status_response = self.client.get(
            "/api/v1/doctors/me/status/"
        )

        self.assertEqual(status_response.status_code, 200)
        self.assertEqual(
            status_response.data["verification_status"],
            "needs_information",
        )
        self.assertIn(
            "clearer registration council",
            status_response.data["requested_information"],
        )

        updated_credentials = dict(
            self.credentials("dentistry"),
            issuing_council="Dental State Council",
        )

        resubmitted = self.client.post(
            self.submit_url,
            updated_credentials,
            format="json",
        )

        self.assertEqual(resubmitted.status_code, 200, resubmitted.data)
        self.assertEqual(
            resubmitted.data["verification_status"],
            "resubmitted",
        )

        self.client.force_authenticate(user=self.platform_admin)

        approved = self.client.post(
            f"{application_url}/approve/",
            {},
            format="json",
        )

        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data["verification_status"], "approved")
        self.assertEqual(self.doctor.verification_events.count(), 5)

    def test_approval_is_rejected_when_professional_credentials_are_incomplete(self):
        self.doctor.verification_status = (
            DoctorProfile.VerificationStatus.PENDING
        )
        self.doctor.professional_category = ""
        self.doctor.issuing_council = ""
        self.doctor.registration_number = ""
        self.doctor.save()

        self.client.force_authenticate(user=self.platform_admin)

        response = self.client.post(
            f"/api/v1/platform/doctors/registrations/{self.doctor.pk}/approve/",
            {},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.doctor.refresh_from_db()
        self.assertEqual(self.doctor.verification_status, "pending")

    def test_updated_approved_credentials_require_a_new_review(self):
        self.doctor.professional_category = (
            DoctorProfile.ProfessionalCategory.MODERN_MEDICINE
        )
        self.doctor.issuing_council = "State Medical Council"
        self.doctor.registration_number = "REG-OLD-123"
        self.doctor.verification_status = (
            DoctorProfile.VerificationStatus.APPROVED
        )
        self.doctor.save()

        self.client.force_authenticate(user=self.doctor_user)

        response = self.client.post(
            self.submit_url,
            self.credentials("pharmacy"),
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["verification_status"], "resubmitted")
        self.assertEqual(response.data["professional_category"], "pharmacy")

        self.doctor.refresh_from_db()
        self.assertEqual(self.doctor.verification_status, "resubmitted")

    def test_only_platform_admin_can_download_private_documents(self):
        self.client.force_authenticate(user=self.doctor_user)

        uploaded = self.client.post(
            self.documents_url,
            {
                "document_type": "registration",
                "file": self.pdf_file(),
            },
            format="multipart",
        )

        self.assertEqual(uploaded.status_code, 201, uploaded.data)
        self.assertNotIn("url", uploaded.data)

        document_id = uploaded.data["id"]

        private_file_path = Path(
            DoctorVerificationDocument.objects.get(
                pk=document_id
            ).file.path
        )

        self.assertNotIn("media", private_file_path.parts)

        download_url = (
            f"/api/v1/platform/doctors/registrations/"
            f"{self.doctor.pk}/documents/{document_id}/"
        )

        self.client.force_authenticate(user=None)
        response = self.client.get(download_url)
        self.assertEqual(response.status_code, 401)

        self.client.force_authenticate(user=self.patient)
        response = self.client.get(download_url)
        self.assertEqual(response.status_code, 403)

        response = self.client.get(self.documents_url)
        self.assertEqual(response.status_code, 403)

        self.client.force_authenticate(user=self.hospital_admin)
        response = self.client.get(download_url)
        self.assertEqual(response.status_code, 403)

        self.client.force_authenticate(user=self.platform_admin)
        downloaded = self.client.get(download_url)

        self.assertEqual(downloaded.status_code, 200)
        self.assertTrue(
            downloaded["Content-Disposition"].startswith("attachment;")
        )
        self.assertEqual(
            downloaded["X-Content-Type-Options"],
            "nosniff",
        )
        self.assertIn("no-store", downloaded["Cache-Control"])

        self.assertEqual(
            DoctorVerificationDocumentAccessEvent.objects.filter(
                document_id=document_id,
                actor=self.platform_admin,
            ).count(),
            1,
        )

        # A streaming response fires request_finished when closed. Keep the
        # TestCase connection open inside its surrounding atomic block.
        request_finished.disconnect(close_old_connections)
        try:
            downloaded.close()
        finally:
            request_finished.connect(close_old_connections)

    def test_file_content_is_validated_not_only_extension_and_size(self):
        self.client.force_authenticate(user=self.doctor_user)

        invalid_pdf = SimpleUploadedFile(
            "not-a-pdf.pdf",
            b"%PDF-1.7 this is not a complete PDF",
            content_type="application/pdf",
        )

        response = self.client.post(
            self.documents_url,
            {
                "document_type": "registration",
                "file": invalid_pdf,
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)

        valid_image = self.client.post(
            self.documents_url,
            {
                "document_type": "qualification",
                "file": self.png_file(),
            },
            format="multipart",
        )

        self.assertEqual(valid_image.status_code, 201, valid_image.data)

        invalid_image = SimpleUploadedFile(
            "not-an-image.png",
            b"\x89PNG\r\n\x1a\nnot an image",
            content_type="image/png",
        )

        response = self.client.post(
            self.documents_url,
            {
                "document_type": "qualification",
                "file": invalid_image,
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)

        oversized = SimpleUploadedFile(
            "oversized.pdf",
            b"%PDF-" + b"0" * (10 * 1024 * 1024),
            content_type="application/pdf",
        )

        response = self.client.post(
            self.documents_url,
            {
                "document_type": "registration",
                "file": oversized,
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)

    def test_review_queue_hides_unsubmitted_profiles_by_default(self):
        self.client.force_authenticate(user=self.platform_admin)

        response = self.client.get(
            "/api/v1/platform/doctors/registrations/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn(
            self.doctor.pk,
            [application["id"] for application in response.data["results"]],
        )

        explicitly_requested = self.client.get(
            "/api/v1/platform/doctors/registrations/?status=not_submitted"
        )

        self.assertEqual(explicitly_requested.status_code, 200)
        self.assertIn(
            self.doctor.pk,
            [
                application["id"]
                for application in explicitly_requested.data["results"]
            ],
        )
