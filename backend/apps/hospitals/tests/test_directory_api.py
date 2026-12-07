from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.roles import grant_role
from apps.hospitals.models import (
    Department,
    DiagnosticTest,
    Facility,
    Hospital,
    HospitalAdminMembership,
    HospitalService,
)


class HospitalDirectoryApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            email="directory-admin@example.com",
            password="Strong-pass-123",
            full_name="Directory Admin",
        )
        self.other_admin = User.objects.create_user(
            email="other-directory-admin@example.com",
            password="Strong-pass-123",
            full_name="Other Admin",
        )
        self.superuser = User.objects.create_superuser(
            email="directory-root@example.com",
            password="Strong-pass-123",
            full_name="Root",
        )
        self.platform_admin = User.objects.create_user(
            email="directory-platform@example.com",
            password="Strong-pass-123",
            full_name="Platform",
        )
        grant_role(self.platform_admin, "platform_admin", granted_by=self.superuser)
        self.hospital = self.create_hospital(
            "Directory Hospital",
            "directory@example.com",
            Hospital.Status.APPROVED,
        )
        self.other_hospital = self.create_hospital(
            "Other Directory Hospital",
            "other-directory@example.com",
            Hospital.Status.APPROVED,
        )
        self.pending_hospital = self.create_hospital(
            "Pending Directory Hospital",
            "pending-directory@example.com",
            Hospital.Status.PENDING,
        )
        HospitalAdminMembership.objects.create(user=self.admin, hospital=self.hospital)
        HospitalAdminMembership.objects.create(user=self.other_admin, hospital=self.other_hospital)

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

    def authenticate(self, user=None):
        self.client.force_authenticate(user=user or self.admin)

    def test_department_crud_and_soft_delete(self):
        self.authenticate()
        base = f"/api/v1/hospitals/{self.hospital.pk}/departments/"
        response = self.client.post(base, {"name": "  Heart   Care ", "description": " Cardiology "}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        department_id = response.data["id"]
        department = Department.objects.get(pk=department_id)
        self.assertEqual(department.name, "Heart Care")
        self.assertEqual(self.client.get(base).data["count"], 1)

        response = self.client.patch(
            f"{base}{department_id}/",
            {"description": "Specialist care"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["description"], "Specialist care")

        response = self.client.delete(f"{base}{department_id}/")
        self.assertEqual(response.status_code, 204)
        department.refresh_from_db()
        self.assertFalse(department.is_active)
        self.assertEqual(self.client.get(f"/api/v1/public/hospitals/{self.hospital.pk}/departments/").data["count"], 0)

    def test_department_name_is_unique_per_hospital_case_insensitively(self):
        self.authenticate()
        path = f"/api/v1/hospitals/{self.hospital.pk}/departments/"
        self.assertEqual(self.client.post(path, {"name": "Cardiology"}, format="json").status_code, 201)
        duplicate = self.client.post(path, {"name": " cardiology "}, format="json")
        self.assertEqual(duplicate.status_code, 400, duplicate.data)
        other_path = f"/api/v1/hospitals/{self.other_hospital.pk}/departments/"
        self.authenticate(self.other_admin)
        self.assertEqual(self.client.post(other_path, {"name": "Cardiology"}, format="json").status_code, 201)

    def test_department_management_requires_hospital_membership_and_approved_hospital(self):
        path = f"/api/v1/hospitals/{self.hospital.pk}/departments/"
        self.assertEqual(self.client.get(path).status_code, 401)
        self.authenticate(self.other_admin)
        self.assertEqual(self.client.get(path).status_code, 403)
        self.authenticate()
        pending_path = f"/api/v1/hospitals/{self.pending_hospital.pk}/departments/"
        self.assertEqual(self.client.get(pending_path).status_code, 403)

    def test_platform_admin_can_manage_approved_hospital_departments(self):
        self.authenticate(self.platform_admin)
        response = self.client.post(
            f"/api/v1/hospitals/{self.hospital.pk}/departments/",
            {"name": "Platform Department"},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)

    def test_facility_crud_and_validation(self):
        self.authenticate()
        path = f"/api/v1/hospitals/{self.hospital.pk}/facilities/"
        invalid = self.client.post(
            path,
            {"name": "Imaging", "category": "imaging", "charges": "-1.00"},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        invalid_hours = self.client.post(
            path,
            {"name": "Imaging", "category": "imaging", "opening_time": "08:00:00"},
            format="json",
        )
        self.assertEqual(invalid_hours.status_code, 400)

        response = self.client.post(
            path,
            {
                "name": "Medical Imaging",
                "category": "imaging",
                "description": "Diagnostic imaging",
                "opening_time": "08:00:00",
                "closing_time": "20:00:00",
                "charges": "50.00",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        facility_id = response.data["id"]
        self.assertEqual(self.client.get(path).data["count"], 1)
        self.assertEqual(
            self.client.patch(f"{path}{facility_id}/", {"availability": "maintenance"}, format="json").status_code,
            200,
        )
        public_path = f"/api/v1/public/hospitals/{self.hospital.pk}/facilities/"
        self.assertEqual(self.client.get(public_path).data["count"], 0)
        self.assertEqual(self.client.delete(f"{path}{facility_id}/").status_code, 204)
        self.assertFalse(Facility.objects.get(pk=facility_id).is_active)

    def test_facilities_are_tenant_scoped(self):
        facility = Facility.objects.create(
            hospital=self.hospital,
            name="Emergency",
            category=Facility.Category.EMERGENCY,
        )
        self.authenticate(self.other_admin)
        response = self.client.get(
            f"/api/v1/hospitals/{self.other_hospital.pk}/facilities/{facility.pk}/"
        )
        self.assertEqual(response.status_code, 404)

    def test_hospital_resource_items_cannot_be_read_updated_or_deleted_by_another_hospital(self):
        department = Department.objects.create(hospital=self.hospital, name="Cardiology")
        facility = Facility.objects.create(
            hospital=self.hospital,
            name="Emergency",
            category=Facility.Category.EMERGENCY,
        )
        service = HospitalService.objects.create(
            hospital=self.hospital,
            department=department,
            name="Consultation",
            category=HospitalService.Category.CONSULTATION,
            price="500.00",
        )
        diagnostic = DiagnosticTest.objects.create(
            hospital=self.hospital,
            department=department,
            name="Blood test",
            category=DiagnosticTest.Category.BLOOD,
            price="250.00",
        )
        resources = (
            ("departments", department),
            ("facilities", facility),
            ("services", service),
            ("diagnostics", diagnostic),
        )
        self.authenticate(self.other_admin)
        for resource, record in resources:
            detail_url = f"/api/v1/hospitals/{self.other_hospital.pk}/{resource}/{record.pk}/"
            self.assertEqual(self.client.get(detail_url).status_code, 404, resource)
            self.assertEqual(
                self.client.patch(detail_url, {"name": "Unauthorized change"}, format="json").status_code,
                404,
                resource,
            )
            self.assertEqual(self.client.delete(detail_url).status_code, 404, resource)
        for record in (department, facility, service, diagnostic):
            record.refresh_from_db()
            self.assertTrue(record.is_active)

    def test_patient_doctor_and_unauthenticated_users_cannot_access_hospital_crud(self):
        patient = User.objects.create_user(
            email="directory-patient@example.com",
            password="Patient-Password-123!",
            full_name="Directory Patient",
        )
        doctor = User.objects.create_user(
            email="directory-doctor@example.com",
            password="Doctor-Password-123!",
            full_name="Directory Doctor",
        )
        grant_role(patient, "patient")
        grant_role(doctor, "doctor", granted_by=self.superuser)
        paths = (
            "departments",
            "facilities",
            "services",
            "diagnostics",
        )
        for user in (patient, doctor):
            self.authenticate(user)
            for resource in paths:
                collection_url = f"/api/v1/hospitals/{self.hospital.pk}/{resource}/"
                self.assertEqual(self.client.get(collection_url).status_code, 403, (user.email, resource))
                self.assertEqual(
                    self.client.post(collection_url, {}, format="json").status_code,
                    403,
                    (user.email, resource),
                )
        self.client.force_authenticate(user=None)
        for resource in paths:
            collection_url = f"/api/v1/hospitals/{self.hospital.pk}/{resource}/"
            self.assertEqual(self.client.get(collection_url).status_code, 401, resource)

    def test_public_departments_and_facilities_exclude_unapproved_or_inactive_records(self):
        active = Department.objects.create(hospital=self.hospital, name="Active Department")
        Department.objects.create(hospital=self.hospital, name="Inactive Department", is_active=False)
        Facility.objects.create(hospital=self.hospital, name="Active Facility", category="other")
        Facility.objects.create(
            hospital=self.hospital,
            name="Unavailable Facility",
            category="other",
            availability=Facility.Availability.UNAVAILABLE,
        )
        public_departments = self.client.get(
            f"/api/v1/public/hospitals/{self.hospital.pk}/departments/"
        )
        self.assertEqual(public_departments.data["count"], 1)
        self.assertEqual(public_departments.data["results"][0]["id"], active.pk)
        self.assertEqual(
            self.client.get(
                f"/api/v1/public/hospitals/{self.pending_hospital.pk}/departments/"
            ).status_code,
            404,
        )
        public_facility_response = self.client.get(
            f"/api/v1/public/hospitals/{self.hospital.pk}/facilities/"
        )
        self.assertEqual(public_facility_response.data["count"], 1)
        self.assertNotIn("is_active", public_facility_response.data["results"][0])
        self.assertNotIn("created_at", public_facility_response.data["results"][0])
        self.assertNotIn("updated_at", public_facility_response.data["results"][0])

    def test_services_and_diagnostics_crud_validation_and_department_isolation(self):
        department = Department.objects.create(hospital=self.hospital, name="Cardiology")
        other_department = Department.objects.create(
            hospital=self.other_hospital,
            name="Other Cardiology",
        )
        self.authenticate()
        services_url = f"/api/v1/hospitals/{self.hospital.pk}/services/"
        invalid_service = self.client.post(
            services_url,
            {"name": "Consultation", "category": "consultation", "price": "-0.01"},
            format="json",
        )
        self.assertEqual(invalid_service.status_code, 400)
        cross_hospital_service = self.client.post(
            services_url,
            {
                "name": "Other Hospital Consultation",
                "department": other_department.pk,
                "category": "consultation",
                "price": "500.00",
            },
            format="json",
        )
        self.assertEqual(cross_hospital_service.status_code, 400)
        service_response = self.client.post(
            services_url,
            {
                "name": "Cardiology Consultation",
                "department": department.pk,
                "category": "consultation",
                "price": "500.00",
            },
            format="json",
        )
        self.assertEqual(service_response.status_code, 201, service_response.data)
        service_id = service_response.data["id"]
        service_path = f"{services_url}{service_id}/"
        self.assertEqual(
            self.client.patch(service_path, {"price": "600.00"}, format="json").data["price"],
            "600.00",
        )
        self.assertEqual(self.client.delete(service_path).status_code, 204)
        self.assertFalse(HospitalService.objects.get(pk=service_id).is_active)

        diagnostics_url = f"/api/v1/hospitals/{self.hospital.pk}/diagnostics/"
        invalid_test = self.client.post(
            diagnostics_url,
            {
                "name": "CBC",
                "code": "CBC01",
                "category": "blood",
                "price": "-10.00",
                "turnaround_time_minutes": 60,
            },
            format="json",
        )
        self.assertEqual(invalid_test.status_code, 400)
        cross_hospital_test = self.client.post(
            diagnostics_url,
            {
                "name": "Other test",
                "department": other_department.pk,
                "category": "blood",
                "price": "100.00",
            },
            format="json",
        )
        self.assertEqual(cross_hospital_test.status_code, 400)
        payload = {
            "name": "Complete Blood Count",
            "code": "CBC01",
            "department": department.pk,
            "category": "blood",
            "price": "250.00",
            "turnaround_time_minutes": 60,
        }
        diagnostic_response = self.client.post(diagnostics_url, payload, format="json")
        self.assertEqual(diagnostic_response.status_code, 201, diagnostic_response.data)
        diagnostic_id = diagnostic_response.data["id"]
        duplicate_code = self.client.post(
            diagnostics_url,
            dict(payload, name="Different Test"),
            format="json",
        )
        self.assertEqual(duplicate_code.status_code, 400, duplicate_code.data)
        detail_path = f"{diagnostics_url}{diagnostic_id}/"
        self.assertEqual(
            self.client.patch(detail_path, {"turnaround_time_minutes": 90}, format="json").status_code,
            200,
        )
        self.assertEqual(self.client.delete(detail_path).status_code, 204)
        self.assertFalse(DiagnosticTest.objects.get(pk=diagnostic_id).is_active)

    def test_public_pricing_comparison_filters_sorting_and_pagination(self):
        department = Department.objects.create(hospital=self.hospital, name="General Medicine")
        HospitalService.objects.create(
            hospital=self.hospital,
            department=department,
            name="General Consultation",
            category=HospitalService.Category.CONSULTATION,
            price="500.00",
        )
        HospitalService.objects.create(
            hospital=self.other_hospital,
            name="Specialist Consultation",
            category=HospitalService.Category.CONSULTATION,
            price="900.00",
        )
        HospitalService.objects.create(
            hospital=self.pending_hospital,
            name="Pending Hospital Consultation",
            category=HospitalService.Category.CONSULTATION,
            price="10.00",
        )
        ordered = self.client.get(
            "/api/v1/public/compare/services/",
            {"category": "consultation", "min_price": "400", "max_price": "1000", "ordering": "price_desc"},
        )
        self.assertEqual(ordered.status_code, 200, ordered.data)
        self.assertEqual(ordered.data["count"], 2)
        self.assertEqual(ordered.data["results"][0]["price"], "900.00")
        self.assertEqual(
            self.client.get("/api/v1/public/compare/services/", {"name": "General"}).data["count"],
            1,
        )
        self.assertEqual(
            self.client.get(
                "/api/v1/public/compare/services/",
                {"min_price": "1000", "max_price": "1"},
            ).status_code,
            400,
        )

        for index in range(22):
            DiagnosticTest.objects.create(
                hospital=self.hospital,
                name=f"Blood Test {index:02}",
                code=f"BLOOD{index:02}",
                category=DiagnosticTest.Category.BLOOD,
                price=f"{index + 1}.00",
                turnaround_time_minutes=60,
            )
        first_page = self.client.get(
            "/api/v1/public/compare/diagnostics/",
            {"category": "blood", "ordering": "price_asc"},
        )
        self.assertEqual(first_page.data["count"], 22)
        self.assertEqual(len(first_page.data["results"]), 20)
        self.assertEqual(first_page.data["results"][0]["price"], "1.00")
        second_page = self.client.get(
            "/api/v1/public/compare/diagnostics/",
            {"category": "blood", "ordering": "price_asc", "page": 2},
        )
        self.assertEqual(len(second_page.data["results"]), 2)

    def test_public_services_and_diagnostics_require_available_active_records_and_safe_fields(self):
        service = HospitalService.objects.create(
            hospital=self.hospital,
            name="Public consultation",
            description="Available consultation information",
            category=HospitalService.Category.CONSULTATION,
            price="500.00",
        )
        unavailable_service = HospitalService.objects.create(
            hospital=self.hospital,
            name="Unavailable consultation",
            category=HospitalService.Category.CONSULTATION,
            price="100.00",
            is_available=False,
        )
        inactive_service = HospitalService.objects.create(
            hospital=self.hospital,
            name="Inactive consultation",
            category=HospitalService.Category.CONSULTATION,
            price="100.00",
            is_active=False,
        )
        HospitalService.objects.create(
            hospital=self.pending_hospital,
            name="Pending hospital consultation",
            category=HospitalService.Category.CONSULTATION,
            price="1.00",
        )
        diagnostic = DiagnosticTest.objects.create(
            hospital=self.hospital,
            name="Public blood panel",
            code="PRIVATE-CODE",
            description="Available diagnostic information",
            category=DiagnosticTest.Category.BLOOD,
            price="250.00",
            turnaround_time_minutes=60,
        )
        unavailable_diagnostic = DiagnosticTest.objects.create(
            hospital=self.hospital,
            name="Unavailable test",
            code="UNAVAILABLE-1",
            category=DiagnosticTest.Category.BLOOD,
            price="100.00",
            is_available=False,
        )
        inactive_diagnostic = DiagnosticTest.objects.create(
            hospital=self.hospital,
            name="Inactive test",
            code="INACTIVE-1",
            category=DiagnosticTest.Category.BLOOD,
            price="100.00",
            is_active=False,
        )
        DiagnosticTest.objects.create(
            hospital=self.pending_hospital,
            name="Pending hospital test",
            code="PENDING-1",
            category=DiagnosticTest.Category.BLOOD,
            price="1.00",
        )

        services_url = f"/api/v1/public/hospitals/{self.hospital.pk}/services/"
        diagnostics_url = f"/api/v1/public/hospitals/{self.hospital.pk}/diagnostics/"
        services = self.client.get(services_url)
        diagnostics = self.client.get(diagnostics_url)
        self.assertEqual(services.status_code, 200)
        self.assertEqual(services.data["count"], 1)
        self.assertEqual(services.data["results"][0]["id"], service.pk)
        self.assertEqual(diagnostics.status_code, 200)
        self.assertEqual(diagnostics.data["count"], 1)
        self.assertEqual(diagnostics.data["results"][0]["id"], diagnostic.pk)
        self.assertEqual(diagnostics.data["results"][0]["price"], "250.00")
        for data in (services.data["results"][0], diagnostics.data["results"][0]):
            self.assertNotIn("is_active", data)
            self.assertNotIn("is_available", data)
            self.assertNotIn("created_at", data)
            self.assertNotIn("updated_at", data)
        self.assertNotIn("code", diagnostics.data["results"][0])

        for path in (
            f"{services_url}{unavailable_service.pk}/",
            f"{services_url}{inactive_service.pk}/",
            f"{diagnostics_url}{unavailable_diagnostic.pk}/",
            f"{diagnostics_url}{inactive_diagnostic.pk}/",
            f"{services_url}{service.pk + 100}/",
            f"{diagnostics_url}{diagnostic.pk + 100}/",
        ):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(
            self.client.get(f"/api/v1/public/hospitals/{self.pending_hospital.pk}/services/").status_code,
            404,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/public/hospitals/{self.pending_hospital.pk}/diagnostics/").status_code,
            404,
        )

        comparison_services = self.client.get("/api/v1/public/compare/services/")
        comparison_diagnostics = self.client.get("/api/v1/public/compare/diagnostics/")
        self.assertEqual(comparison_services.data["count"], 1)
        self.assertEqual(comparison_services.data["results"][0]["id"], service.pk)
        self.assertEqual(comparison_diagnostics.data["count"], 1)
        self.assertEqual(comparison_diagnostics.data["results"][0]["id"], diagnostic.pk)
        self.assertNotIn("code", comparison_diagnostics.data["results"][0])
