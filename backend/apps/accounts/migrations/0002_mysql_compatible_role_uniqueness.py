from django.db import migrations, models


def remove_legacy_constraint(apps, schema_editor):
    UserRole = apps.get_model("accounts", "UserRole")
    constraint = next(
        constraint
        for constraint in UserRole._meta.constraints
        if constraint.name == "accounts_unique_active_role"
    )
    with schema_editor.connection.cursor() as cursor:
        existing = schema_editor.connection.introspection.get_constraints(
            cursor,
            UserRole._meta.db_table,
        )
    if constraint.name in existing:
        schema_editor.remove_constraint(UserRole, constraint)


def restore_legacy_constraint(apps, schema_editor):
    UserRole = apps.get_model("accounts", "UserRole")
    constraint = next(
        constraint
        for constraint in UserRole._meta.constraints
        if constraint.name == "accounts_unique_active_role"
    )
    with schema_editor.connection.cursor() as cursor:
        existing = schema_editor.connection.introspection.get_constraints(
            cursor,
            UserRole._meta.db_table,
        )
    if constraint.name not in existing:
        schema_editor.add_constraint(UserRole, constraint)


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunPython(
                    remove_legacy_constraint,
                    restore_legacy_constraint,
                ),
                migrations.AddField(
                    model_name="userrole",
                    name="active_key",
                    field=models.GeneratedField(
                        db_persist=True,
                        expression=models.Case(
                            models.When(revoked_at__isnull=True, then=models.Value(1)),
                            default=models.Value(None),
                            output_field=models.IntegerField(),
                        ),
                        output_field=models.IntegerField(null=True),
                    ),
                ),
                migrations.AddConstraint(
                    model_name="userrole",
                    constraint=models.UniqueConstraint(
                        fields=("user", "role", "active_key"),
                        name="accounts_unique_active_role",
                    ),
                ),
            ],
            state_operations=[
                migrations.RemoveConstraint(
                    model_name="userrole",
                    name="accounts_unique_active_role",
                ),
                migrations.AddField(
                    model_name="userrole",
                    name="active_key",
                    field=models.GeneratedField(
                        db_persist=True,
                        expression=models.Case(
                            models.When(revoked_at__isnull=True, then=models.Value(1)),
                            default=models.Value(None),
                            output_field=models.IntegerField(),
                        ),
                        output_field=models.IntegerField(null=True),
                    ),
                ),
                migrations.AddConstraint(
                    model_name="userrole",
                    constraint=models.UniqueConstraint(
                        fields=("user", "role", "active_key"),
                        name="accounts_unique_active_role",
                    ),
                ),
            ],
        ),
    ]
