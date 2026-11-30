# HealthNav MySQL Migration Recovery Findings

## Inspection performed

All inspection was read-only. No schema, migration history, or data was changed; no backup was made because no modifying operation was attempted.

The configured database is MySQL 8.4.13, database `healthnav`. Inspection found:

- `django_migrations` records `admin.0001_initial`, `admin.0002`, and `admin.0003` before any current `accounts` or `hospitals` migration.
- The migration history also includes `hospital_management.0001_initial`, for which this backend repository has no migration files.
- Legacy tables include `auth_user`, `django_admin_log`, and multiple `hospital_management_*` tables.
- Read-only row counts found one legacy user, one admin log, and existing hospital, doctor, department, facility, service, and doctor-request records.
- `accounts_user` and the current `hospitals_*` tables are not present.

## Root cause

The current migration files have the correct fresh-install dependency direction: `accounts.0001_initial` creates the configured custom user, and Django's admin migration has a swappable dependency on that user. The live database was previously migrated while the default `auth.User` was configured (or before `accounts.User` was part of the project). Its `admin.0001_initial` row is therefore recorded before the now-required `accounts.0001_initial`, which Django correctly rejects.

The old `auth_user` and admin-log tables plus the `hospital_management` migration record show this is not an empty database. Reversing/faking admin history or applying current migrations without a conversion plan could orphan the legacy user/admin-log relationship or obscure the status of the old hospital data.

## Constraint compatibility change

MySQL does not enforce Django's conditional `UniqueConstraint`. The two active-only constraints now use a stored generated nullable `active_key`:

- Active role/membership rows evaluate to `1`; a normal unique index prevents duplicates.
- Revoked/inactive history rows evaluate to `NULL`; MySQL permits multiple `NULL` values in a unique index, preserving history.
- The migration removes the old partial constraint only if that index exists, so it can migrate SQLite databases with the old index and MySQL databases where the conditional constraint was not created.

This design uses supported generated columns and ordinary unique constraints on both MySQL and SQLite. Database constraints are the final concurrency-safe enforcement; application flows should still handle duplicate-key conflicts.

## Recovery status and safe next step

No live MySQL migration was run. Before any such work:

1. Make and verify a full MySQL backup using the configured database credentials.
2. Inspect the legacy table definitions and migration source/release that created `hospital_management`.
3. Decide and document how to preserve/migrate the existing `auth_user` record, its admin log foreign key, permission relationships, and legacy hospital data. Do not assume the legacy hospital app's records map directly to the new models.
4. Test that exact migration/retention procedure against a restored copy of the database.
5. Only then perform the reviewed production/local-database migration and verify row counts and foreign keys.

Do not delete `django_migrations` rows, drop tables, fake migrations, flush data, or remove legacy tables as a shortcut. Fresh installations can use the current migration graph; the existing database remains blocked until its legacy schema is reconciled.
