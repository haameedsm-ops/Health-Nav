import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("hospitals", "0005_alter_hospital_status_and_more"),
        ("doctors", "0006_doctor_registration_number_unique"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="DoctorHospitalInvitation",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("designation", models.CharField(blank=True, default="", max_length=150)),
                ("message", models.TextField(blank=True, default="", max_length=2000)),
                ("status", models.CharField(choices=[("pending", "Pending"), ("accepted", "Accepted"), ("rejected", "Rejected"), ("expired", "Expired"), ("cancelled", "Cancelled")], default="pending", max_length=20)),
                ("token_hash", models.CharField(editable=False, max_length=64, unique=True)),
                ("expires_at", models.DateTimeField()),
                ("responded_at", models.DateTimeField(blank=True, null=True)),
                ("response_reason", models.TextField(blank=True, default="", max_length=2000)),
                ("cancelled_at", models.DateTimeField(blank=True, null=True)),
                ("active_key", models.GeneratedField(db_persist=True, expression=models.Case(models.When(status="pending", then=models.Value(1)), default=models.Value(None), output_field=models.IntegerField()), output_field=models.IntegerField(null=True))),
                ("cancelled_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="cancelled_doctor_invitations", to=settings.AUTH_USER_MODEL)),
                ("department", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="doctor_invitations", to="hospitals.department")),
                ("doctor", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="hospital_invitations", to="doctors.doctorprofile")),
                ("hospital", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="doctor_invitations", to="hospitals.hospital")),
                ("invited_by", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="sent_doctor_invitations", to=settings.AUTH_USER_MODEL)),
                ("responded_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="responded_doctor_invitations", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-created_at", "-id"]},
        ),
        migrations.AddConstraint(
            model_name="doctorhospitalinvitation",
            constraint=models.UniqueConstraint(fields=("hospital", "doctor", "active_key"), name="doctors_unique_pending_hospital_invitation"),
        ),
        migrations.AddField(
            model_name="doctorhospitalaffiliation",
            name="invitation",
            field=models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="affiliation", to="doctors.doctorhospitalinvitation"),
        ),
    ]
