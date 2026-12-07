from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("doctors", "0004_doctorlistingclaim_previous_claim_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="hospitaldoctorlisting",
            name="languages",
            field=models.JSONField(blank=True, default=list),
        ),
    ]