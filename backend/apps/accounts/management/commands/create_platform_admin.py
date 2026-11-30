from contextlib import contextmanager
from getpass import getpass

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.db import IntegrityError, connection, transaction

from apps.accounts.models import User, UserRole
from apps.accounts.roles import bootstrap_platform_admin


class Command(BaseCommand):
    help = "Create the first Platform Admin account interactively."
    bootstrap_lock_name = "healthnav_platform_admin_bootstrap"

    def handle(self, *args, **options):
        if (
            connection.vendor == "mysql"
            and connection.settings_dict.get("NAME") != "healthnav_backend"
        ):
            raise CommandError(
                "The configured MySQL database is not healthnav_backend. "
                "Refusing to create an account in another database."
            )
        with self.bootstrap_lock():
            return self.create_initial_admin()

    @contextmanager
    def bootstrap_lock(self):
        if connection.vendor != "mysql":
            yield
            return

        with connection.cursor() as cursor:
            cursor.execute("SELECT GET_LOCK(%s, 0)", [self.bootstrap_lock_name])
            acquired = cursor.fetchone()[0] == 1
        if not acquired:
            raise CommandError(
                "Another Platform Admin bootstrap command is already running. "
                "Wait for it to finish and try again."
            )
        try:
            yield
        finally:
            with connection.cursor() as cursor:
                cursor.execute("SELECT RELEASE_LOCK(%s)", [self.bootstrap_lock_name])

    def create_initial_admin(self):
        if UserRole.objects.filter(role=UserRole.Role.PLATFORM_ADMIN).exists():
            raise CommandError(
                "A Platform Admin role already exists. This command only creates "
                "the initial Platform Admin; use your authorized account-management "
                "process to provision additional admins."
            )

        email = input("Admin email: ").strip()
        try:
            validate_email(email)
        except ValidationError as exc:
            raise CommandError("Enter a valid email address.") from exc
        email = User.objects.normalize_email(email)
        if User.objects.filter(email__iexact=email).exists():
            raise CommandError(
                "An account with this email already exists. No account or role was changed."
            )

        full_name = " ".join(input("Admin name: ").split())
        if not full_name:
            raise CommandError("Admin name is required.")

        password = getpass("Password: ")
        password_confirmation = getpass("Confirm password: ")
        if not password:
            raise CommandError("Password cannot be blank.")
        if password != password_confirmation:
            raise CommandError("The passwords did not match. No account was created.")

        candidate = User(email=email, full_name=full_name)
        try:
            validate_password(password, user=candidate)
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages)) from exc

        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    email=email,
                    password=password,
                    full_name=full_name,
                    is_active=True,
                )
                bootstrap_platform_admin(user)
        except IntegrityError as exc:
            raise CommandError(
                "The account could not be created because the email or initial "
                "Platform Admin role was created concurrently. No partial account was kept."
            ) from exc
        except ValueError as exc:
            raise CommandError(f"{exc} No account was created.") from exc

        self.stdout.write(
            self.style.SUCCESS(f"Platform Admin account created for {user.email}.")
        )
