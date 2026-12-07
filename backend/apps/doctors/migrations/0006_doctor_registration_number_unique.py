from django.db import migrations, models


def populate_normalized_registration_numbers(apps, schema_editor):
    DoctorProfile = apps.get_model("doctors", "DoctorProfile")
    seen = {}
    duplicates = []

    for doctor in DoctorProfile.objects.exclude(registration_number=""):
        raw_value = doctor.registration_number or ""
        normalized = "".join(character for character in raw_value.upper() if character.isalnum()) or None
        doctor.normalized_registration_number = normalized
        doctor.save(update_fields=["normalized_registration_number"])
        if normalized:
            if normalized in seen:
                duplicates.append(normalized)
            else:
                seen[normalized] = doctor.pk

    if duplicates:
        raise RuntimeError(
            "Cannot add the unique professional registration-number constraint because duplicate normalized registration numbers exist. "
            "Resolve duplicates before applying this migration."
        )


class Migration(migrations.Migration):
    dependencies = [
        ("doctors", "0005_hospitaldoctorlisting_languages"),
    ]

    operations = [
        migrations.AddField(
            model_name="doctorprofile",
            name="normalized_registration_number",
            field=models.CharField(blank=True, editable=False, max_length=100, null=True),
        ),
        migrations.RunPython(
            populate_normalized_registration_numbers,
            migrations.RunPython.noop,
        ),
        migrations.AlterField(
            model_name="doctorprofile",
            name="normalized_registration_number",
            field=models.CharField(blank=True, editable=False, max_length=100, null=True, unique=True),
        ),
    ]
