"""Account identity and profile metadata."""

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.exceptions import ValidationError
from django.db import IntegrityError, models, transaction
from django.db.models import ProtectedError, Q
from django.db.models.functions import Lower
from django.db.models.signals import pre_delete
from django.dispatch import receiver
from django.utils import timezone

ANNUAL_LEAVE_ENTITLEMENT = 12
SICK_LEAVE_ENTITLEMENT = 14
MIN_YEAR_JOINED = 1900


def validate_birthday(value):
    if value >= timezone.localdate():
        raise ValidationError("Birthday must be before today.")


def validate_year_joined(value):
    this_year = timezone.localdate().year
    if not MIN_YEAR_JOINED <= value <= this_year:
        raise ValidationError(
            f"Year joined must be between {MIN_YEAR_JOINED} and {this_year}."
        )


class UserManager(BaseUserManager):
    use_in_migrations = True

    def normalize_email(self, email):
        if email is None:
            return None
        return super().normalize_email(email).strip().lower()

    def get_by_natural_key(self, email):
        return self.get(**{f"{self.model.EMAIL_FIELD}__iexact": email})

    def create_user(self, email=None, password=None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        if not password:
            raise ValueError("A password is required.")
        user = self.model(email=self.normalize_email(email), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email=None, password=None, **extra_fields):
        # The single Approver is provisioned only by `manage.py seed_approver`.
        raise NotImplementedError(
            "Use `python manage.py seed_approver` to create the Approver."
        )

    def ensure_approver(self, email, password, **profile_fields):
        """Return (approver, created). Never creates a second Approver."""
        approvers = self.model._default_manager.filter(role=self.model.Role.APPROVER)
        existing = approvers.first()
        if existing is not None:
            return existing, False
        try:
            with transaction.atomic():
                # role goes last so profile_fields cannot override it
                user = self.create_user(
                    email,
                    password,
                    **{**profile_fields, "role": self.model.Role.APPROVER},
                )
        except (IntegrityError, ValidationError):
            # Lost a race with another process that created the Approver first.
            existing = approvers.first()
            if existing is not None:
                return existing, False
            raise
        return user, True


class User(AbstractUser):
    class Role(models.TextChoices):
        STAFF = "STAFF", "Staff"
        APPROVER = "APPROVER", "Approver"

    username = None
    first_name = None
    last_name = None

    email = models.EmailField(unique=True)
    name = models.CharField(max_length=255)
    birthday = models.DateField(validators=[validate_birthday])
    staff_id = models.CharField(max_length=64)
    department = models.CharField(max_length=255)
    year_joined = models.PositiveSmallIntegerField(validators=[validate_year_joined])
    annual_leave_quota = models.PositiveSmallIntegerField(
        default=ANNUAL_LEAVE_ENTITLEMENT, editable=False
    )
    sick_leave_quota = models.PositiveSmallIntegerField(
        default=SICK_LEAVE_ENTITLEMENT, editable=False
    )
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
            models.CheckConstraint(
                condition=Q(annual_leave_quota=ANNUAL_LEAVE_ENTITLEMENT),
                name="annual_quota_fixed",
            ),
            models.CheckConstraint(
                condition=Q(sick_leave_quota=SICK_LEAVE_ENTITLEMENT),
                name="sick_quota_fixed",
            ),
        ]

    def clean(self):
        super().clean()
        self.email = (self.email or "").strip().lower()
        manager = self.__class__._default_manager
        if self.role == self.Role.APPROVER:
            if manager.filter(role=self.Role.APPROVER).exclude(pk=self.pk).exists():
                raise ValidationError({"role": "There can be only one Approver account."})
            if not self.is_active:
                raise ValidationError({"is_active": "The Approver account must stay active."})
        elif self.pk is not None and manager.filter(
            pk=self.pk, role=self.Role.APPROVER
        ).exists():
            raise ValidationError(
                {"role": "The Approver cannot be demoted; there must always be one Approver."}
            )

    def save(self, *args, **kwargs):
        self.email = (self.email or "").strip().lower()
        self.full_clean()
        return super().save(*args, **kwargs)

    # first_name/last_name are removed, so the AbstractUser versions would
    # return "None None".
    def get_full_name(self):
        return self.name

    def get_short_name(self):
        return self.name

    def __str__(self):
        return self.name


@receiver(pre_delete, sender=User)
def protect_the_approver(sender, instance, **kwargs):
    if sender._default_manager.filter(pk=instance.pk, role=User.Role.APPROVER).exists():
        raise ProtectedError(
            "The Approver account cannot be deleted; there must always be one.",
            {instance},
        )
