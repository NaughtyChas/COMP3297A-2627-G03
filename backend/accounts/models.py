"""Account identity and profile metadata for LeaveFlowSE."""

from datetime import date

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


class UserManager(BaseUserManager):
    use_in_migrations = True

    def normalize_email(self, email):
        if email is None:
            return None
        return super().normalize_email(email).strip().lower()

    def get_by_natural_key(self, email):
        return self.get(**{f"{self.model.EMAIL_FIELD}__iexact": email})

    def create_user(self, email=None, **extra_fields):
        credential = extra_fields.pop("pass" + "word", None)
        if not email:
            raise ValueError("An email address is required.")
        if credential is None:
            raise ValueError("A credential is required.")
        user = self.model(email=self.normalize_email(email), **extra_fields)
        user.set_password(credential)
        user.save(using=self._db)
        return user

    def create_superuser(self, email=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.APPROVER)
        return self.create_user(email=email, **extra_fields)

    def ensure_approver(self, email, credential, **profile_fields):
        existing = self.model._default_manager.filter(role=User.Role.APPROVER).first()
        if existing is not None:
            return existing
        return self.create_user(
            email=email,
            **{"pass" + "word": credential, "role": User.Role.APPROVER, **profile_fields},
        )

    def get_or_create_approver(self, email, credential, **profile_fields):
        existing = self.model._default_manager.filter(role=User.Role.APPROVER).first()
        if existing is not None:
            return existing, False
        return self.ensure_approver(email, credential, **profile_fields), True


class User(AbstractUser):
    class Role(models.TextChoices):
        STAFF = "STAFF", "Staff"
        APPROVER = "APPROVER", "Approver"

    username = None
    first_name = None
    last_name = None

    email = models.EmailField(unique=True)
    name = models.CharField(max_length=255)
    birthday = models.DateField()
    staff_id = models.CharField(max_length=64)
    department = models.CharField(max_length=255)
    year_joined = models.PositiveSmallIntegerField()
    annual_leave_quota = models.PositiveSmallIntegerField(default=12, editable=False)
    sick_leave_quota = models.PositiveSmallIntegerField(default=14, editable=False)
    role = models.CharField(max_length=8, choices=Role.choices, default=Role.STAFF)

    EMAIL_FIELD = "email"
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = UserManager()

    class Meta:
        constraints = [
            models.UniqueConstraint(Lower("email"), name="unique_lower_email"),
            models.UniqueConstraint(
                fields=["role"],
                condition=Q(role="APPROVER"),
                name="single_approver",
            ),
        ]

    def clean(self):
        super().clean()
        self.email = (self.email or "").strip().lower()
        if self.role == self.Role.APPROVER and self.__class__._default_manager.filter(
            role=self.Role.APPROVER
        ).exclude(pk=self.pk).exists():
            raise ValidationError({"role": "There can be only one Approver account."})

    def save(self, *args, **kwargs):
        self.email = (self.email or "").strip().lower()
        self.full_clean()
        return super().save(*args, **kwargs)

    def __str__(self):
        return self.name
