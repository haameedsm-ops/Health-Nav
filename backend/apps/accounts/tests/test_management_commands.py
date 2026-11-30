from io import StringIO
from unittest.mock import patch

from django.core.management import call_command, CommandError
from django.test import TestCase

from apps.accounts.models import User, UserRole


class CreatePlatformAdminCommandTests(TestCase):
    email = "first-admin@example.com"
    password = "M0r3-Secure-Bootstrap-Password!927"

    def test_creates_first_admin_with_hashed_password_and_platform_role(self):
        output = StringIO()
        with (
            patch("builtins.input", side_effect=[self.email, "  First   Platform Admin  "]),
            patch(
                "apps.accounts.management.commands.create_platform_admin.getpass",
                side_effect=[self.password, self.password],
            ),
        ):
            call_command("create_platform_admin", stdout=output)

        user = User.objects.get(email=self.email)
        self.assertEqual(user.full_name, "First Platform Admin")
        self.assertTrue(user.check_password(self.password))
        self.assertNotEqual(user.password, self.password)
        self.assertFalse(user.is_superuser)
        self.assertFalse(user.is_staff)
        self.assertEqual(
            list(user.role_grants.filter(revoked_at__isnull=True).values_list("role", flat=True)),
            [UserRole.Role.PLATFORM_ADMIN],
        )
        self.assertIn("Platform Admin account created", output.getvalue())

    def test_existing_email_is_refused_without_modifying_account(self):
        existing = User.objects.create_user(
            email=self.email,
            password=self.password,
            full_name="Existing Patient",
        )
        with patch("builtins.input", return_value=self.email), self.assertRaisesRegex(
            CommandError, "An account with this email already exists"
        ):
            call_command("create_platform_admin", stdout=StringIO())

        existing.refresh_from_db()
        self.assertEqual(existing.full_name, "Existing Patient")
        self.assertFalse(existing.role_grants.exists())

    def test_existing_platform_admin_prevents_another_bootstrap_account(self):
        existing = User.objects.create_user(
            email="existing-admin@example.com",
            password=self.password,
            full_name="Existing Platform Admin",
        )
        UserRole.objects.create(user=existing, role=UserRole.Role.PLATFORM_ADMIN)

        with self.assertRaisesRegex(CommandError, "only creates the initial Platform Admin"):
            call_command("create_platform_admin", stdout=StringIO())

        self.assertEqual(User.objects.count(), 1)

    def test_mismatched_password_confirmation_creates_nothing(self):
        with (
            patch("builtins.input", side_effect=[self.email, "First Platform Admin"]),
            patch(
                "apps.accounts.management.commands.create_platform_admin.getpass",
                side_effect=[self.password, "Different-Password!927"],
            ),
            self.assertRaisesRegex(CommandError, "passwords did not match"),
        ):
            call_command("create_platform_admin", stdout=StringIO())

        self.assertFalse(User.objects.filter(email=self.email).exists())
