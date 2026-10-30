from datetime import date

from django.db import migrations, models
import django.db.models.functions.text


def populate_required_profile_fields(apps, schema_editor):
    user_model = apps.get_model("accounts", "User")
    user_model.objects.filter(name__isnull=True).update(name="Migrated User")
    user_model.objects.filter(birthday__isnull=True).update(birthday=date(2000, 1, 1))
    user_model.objects.filter(staff_id__isnull=True).update(staff_id="MIGRATED")
    user_model.objects.filter(department__isnull=True).update(department="Unknown")
    user_model.objects.filter(year_joined__isnull=True).update(year_joined=2000)

def normalize_existing_emails(apps, schema_editor):
    user_model = apps.get_model("accounts", "User")
    by_email = {}
    for pk, email in user_model.objects.order_by("pk").values_list("pk", "email"):
        by_email.setdefault(email.strip().lower(), []).append((pk, email))

    clashes = {key: rows for key, rows in by_email.items() if len(rows) > 1}
    if clashes:
        details = "; ".join(
            f"{key}: " + ", ".join(email for _, email in rows)
            for key, rows in clashes.items()
        )
        raise RuntimeError(
            "Cannot add case-insensitive email uniqueness. These accounts differ "
            "only by case or whitespace; merge or rename them first: " + details
        )

    for key, rows in by_email.items():
        pk, email = rows[0]
        if email != key:
            user_model.objects.filter(pk=pk).update(email=key)

def ensure_at_most_one_approver(apps, schema_editor):
    user_model = apps.get_model("accounts", "User")
    approvers = list(
        user_model.objects.filter(role="APPROVER")
        .order_by("pk")
        .values_list("pk", "email")
    )
    if len(approvers) > 1:
        listing = ", ".join(f"{email} (id {pk})" for pk, email in approvers)
        raise RuntimeError(
            "Cannot enforce a single Approver. Several accounts have the "
            "APPROVER role: " + listing + ". Decide which one to keep and set "
            "the others to STAFF, e.g. UPDATE accounts_user SET role = 'STAFF' "
            "WHERE id = <id>; then run migrate again."
        )

class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="annual_leave_quota",
            field=models.PositiveSmallIntegerField(default=12, editable=False),
        ),
        migrations.AddField(
            model_name="user",
            name="birthday",
            field=models.DateField(null=True),
        ),
        migrations.AddField(
            model_name="user",
            name="department",
            field=models.CharField(max_length=255, null=True),
        ),
        migrations.AddField(
            model_name="user",
            name="name",
            field=models.CharField(max_length=255, null=True),
        ),
        migrations.AddField(
            model_name="user",
            name="sick_leave_quota",
            field=models.PositiveSmallIntegerField(default=14, editable=False),
        ),
        migrations.AddField(
            model_name="user",
            name="staff_id",
            field=models.CharField(max_length=64, null=True),
        ),
        migrations.AddField(
            model_name="user",
            name="year_joined",
            field=models.PositiveSmallIntegerField(null=True),
        ),
        migrations.RunPython(populate_required_profile_fields, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="user",
            name="birthday",
            field=models.DateField(),
        ),
        migrations.AlterField(
            model_name="user",
            name="department",
            field=models.CharField(max_length=255),
        ),
        migrations.AlterField(
            model_name="user",
            name="name",
            field=models.CharField(max_length=255),
        ),
        migrations.AlterField(
            model_name="user",
            name="staff_id",
            field=models.CharField(max_length=64),
        ),
        migrations.AlterField(
            model_name="user",
            name="year_joined",
            field=models.PositiveSmallIntegerField(),
        ),
        migrations.RunPython(normalize_existing_emails, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.UniqueConstraint(
                django.db.models.functions.text.Lower("email"),
                name="unique_lower_email",
            ),
        ),
        migrations.RunPython(ensure_at_most_one_approver, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.UniqueConstraint(
                condition=models.Q(("role", "APPROVER")),
                fields=("role",),
                name="single_approver",
            ),
        ),
    ]
