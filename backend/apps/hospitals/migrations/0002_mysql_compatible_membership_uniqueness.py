from django.conf import settings
from django.db import migrations, models


def remove_legacy_constraint(apps, schema_editor):
    Membership = apps.get_model("hospitals", "HospitalAdminMembership")
    constraint = next(
        constraint
        for constraint in Membership._meta.constraints
        if constraint.name == "hospitals_unique_active_membership"
    )
    with schema_editor.connection.cursor() as cursor:
        existing = schema_editor.connection.introspection.get_constraints(
            cursor,
            Membership._meta.db_table,
        )
    if constraint.name in existing:
        schema_editor.remove_constraint(Membership, constraint)


def restore_legacy_constraint(apps, schema_editor):
    Membership = apps.get_model("hospitals", "HospitalAdminMembership")
    constraint = next(
        constraint
        for constraint in Membership._meta.constraints
        if constraint.name == "hospitals_unique_active_membership"
    )
    with schema_editor.connection.cursor() as cursor:
        existing = schema_editor.connection.introspection.get_constraints(
            cursor,
            Membership._meta.db_table,
        )
    if constraint.name not in existing:
        schema_editor.add_constraint(Membership, constraint)


class Migration(migrations.Migration):
    dependencies = [
        ("hospitals", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunPython(
                    remove_legacy_constraint,
                    restore_legacy_constraint,
                ),
                migrations.AddField(
                    model_name="hospitaladminmembership",
                    name="active_key",
                    field=models.GeneratedField(
                        db_persist=True,
                        expression=models.Case(
                            models.When(status="active", then=models.Value(1)),
                            default=models.Value(None),
                            output_field=models.IntegerField(),
                        ),
                        output_field=models.IntegerField(null=True),
                    ),
                ),
                migrations.AddConstraint(
                    model_name="hospitaladminmembership",
                    constraint=models.UniqueConstraint(
                        fields=("user", "hospital", "active_key"),
                        name="hospitals_unique_active_membership",
                    ),
                ),
            ],
            state_operations=[
                migrations.RemoveConstraint(
                    model_name="hospitaladminmembership",
                    name="hospitals_unique_active_membership",
                ),
                migrations.AddField(
                    model_name="hospitaladminmembership",
                    name="active_key",
                    field=models.GeneratedField(
                        db_persist=True,
                        expression=models.Case(
                            models.When(status="active", then=models.Value(1)),
                            default=models.Value(None),
                            output_field=models.IntegerField(),
                        ),
                        output_field=models.IntegerField(null=True),
                    ),
                ),
                migrations.AddConstraint(
                    model_name="hospitaladminmembership",
                    constraint=models.UniqueConstraint(
                        fields=("user", "hospital", "active_key"),
                        name="hospitals_unique_active_membership",
                    ),
                ),
            ],
        ),
    ]
