"""Leave application storage (#10). Business rules live in leave.rules."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models


class LeaveApplication(models.Model):
    class Type(models.TextChoices):
        ANNUAL = "ANNUAL", "Annual"
        SICK = "SICK", "Sick"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Cancelled"

    applicant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="leave_applications",
    )
    type = models.CharField(max_length=8, choices=Type.choices)
    start_date = models.DateField()
    end_date = models.DateField()
    # Inclusive calendar-day count, derived in clean() from start/end date.
    days = models.PositiveSmallIntegerField(editable=False)
    reason = models.CharField(max_length=1000, blank=True, default="")
    status = models.CharField(
        max_length=9, choices=Status.choices, default=Status.PENDING
    )
    approval_comment = models.CharField(max_length=1000, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start_date", "id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="leave_end_not_before_start",
            ),
            models.CheckConstraint(
                condition=models.Q(days__gte=1),
                name="leave_days_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["applicant", "status"]),
            models.Index(fields=["start_date"]),
        ]

    def clean(self):
        super().clean()
        if self.start_date and self.end_date:
            if self.end_date < self.start_date:
                raise ValidationError(
                    {"end_date": "End date cannot be before the start date."}
                )
            self.days = (self.end_date - self.start_date).days + 1

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.applicant_id} {self.type} {self.start_date}..{self.end_date} ({self.status})"
