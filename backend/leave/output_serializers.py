"""The contract's Leave object, for responses.

Every leave endpoint that returns a leave (history, detail, create, edit,
cancel) should use this one serializer so all pages see the same shape and the
same `can_edit` / `can_cancel` meaning. Pass `request` in the serializer
context; `today` is optional and defaults to the Hong Kong business date.
"""

from django.utils import timezone
from rest_framework import serializers

from accounts.models import User

from .eligibility import can_cancel, can_edit
from .models import LeaveApplication


class LeaveSerializer(serializers.ModelSerializer):
    can_edit = serializers.SerializerMethodField()
    can_cancel = serializers.SerializerMethodField()

    class Meta:
        model = LeaveApplication
        fields = (
            "id",
            "applicant",
            "type",
            "start_date",
            "end_date",
            "days",
            "reason",
            "status",
            "approval_comment",
            "created_at",
            "updated_at",
            "can_edit",
            "can_cancel",
        )

    def _viewer(self):
        return self.context["request"].user

    def get_can_edit(self, leave):
        return can_edit(leave, self._viewer())

    def get_can_cancel(self, leave):
        today = self.context.get("today") or timezone.localdate()
        return can_cancel(leave, self._viewer(), today)


class ApplicantSummarySerializer(serializers.ModelSerializer):
    """Just enough of the applicant to display a record. The values are the
    applicant's current details, not a snapshot. No email, birthday or quotas."""

    class Meta:
        model = User
        fields = ("id", "name", "staff_id", "department")


class LeaveWithApplicantSerializer(LeaveSerializer):
    """The Leave object plus `applicant_summary`, for Approver-facing lists
    (staff records by date here, the approval queue and decisions in #15)."""

    applicant_summary = ApplicantSummarySerializer(source="applicant", read_only=True)

    class Meta(LeaveSerializer.Meta):
        fields = LeaveSerializer.Meta.fields + ("applicant_summary",)