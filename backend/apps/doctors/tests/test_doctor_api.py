from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.roles import grant_role
from apps.hospitals.models import Department, Hospital, HospitalAdminMembership
from apps.doctors.models import (
    DoctorAffiliationEvent,
    DoctorHospitalAffiliation,
    DoctorProfile,
    DoctorVerificationEvent,
)


class DoctorApiTests(TestCase):
    registration_payload = {
        "full_name": "Aarav Kulkarni",
        "email": "aarav@example.com",
        "password": "Strong-Doctor-123!",
        "phone": "+91 98765 43210",
        "qualifications": "MBBS, MD",
        "specialization": "Cardiology",
        "experience_years": 8,
        "registration_number": "MED-REG-12345",
        "biography": "Experienced cardiologist.",
        "languages": ["English", "Marathi"],
        "consultation_fee": "800.00",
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
        self.assertIn("access", response.data)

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
        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [self.verified_doctor.pk],
        )
        doctor_data = response.data["results"][0]
        self.assertEqual(len(doctor_data["affiliations"]), 1)
        self.assertEqual(doctor_data["affiliations"][0]["hospital_id"], self.hospital.pk)
        self.assertEqual(
            set(doctor_data["affiliations"][0]),
            {"hospital_id", "hospital_name", "city", "department_name", "designation"},
        )
        for private_field in (
            "email",
            "registration_number",
            "verification_status",
            "reviewed_at",
            "reviewed_by",
            "rejection_reason",
            "password",
        ):
            self.assertNotIn(private_field, doctor_data)

        for doctor in (self.doctor, rejected, inactive_profile, inactive_user_profile, no_public_affiliation):
            self.assertEqual(
                self.client.get(f"/api/v1/public/doctors/{doctor.pk}/").status_code,
                404,
            )
        self.assertEqual(self.client.get("/api/v1/public/doctors/999999/").status_code, 404)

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
