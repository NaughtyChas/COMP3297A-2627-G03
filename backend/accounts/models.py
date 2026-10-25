"""Account identity skeleton, fixed before the first migration.

Django cannot cleanly swap AUTH_USER_MODEL once other models reference it, so
the foundation establishes email-based identity and the business role now.
Personal-information fields, entitlements, the single-Approver rule and
Approver provisioning are added by #6 in later migrations.
"""

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        user = self.model(email=email.strip().lower(), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):
    class Role(models.TextChoices):
        STAFF = "STAFF", "Staff"
        APPROVER = "APPROVER", "Approver"

    # Email is the sign-in identifier; leave records reference the stable ID.
    username = None
    first_name = None
    last_name = None
    email = models.EmailField(unique=True)
    # Business role; unrelated to Django's is_staff/is_superuser flags.
    role = models.CharField(max_length=8, choices=Role.choices, default=Role.STAFF)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = UserManager()
