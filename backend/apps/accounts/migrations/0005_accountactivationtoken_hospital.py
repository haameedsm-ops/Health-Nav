import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_account_activation"),
        ("hospitals", "0005_alter_hospital_status_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="accountactivationtoken",
            name="hospital",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="account_activation_tokens",
                to="hospitals.hospital",
            ),
        ),
        migrations.AddField(
            model_name="accountactivationtoken",
            name="hospital_membership",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="account_activation_tokens",
                to="hospitals.hospitaladminmembership",
            ),
        ),
    ]
