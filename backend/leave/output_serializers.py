"""The contract's Leave object, for responses.

Every leave endpoint that returns a leave (history, detail, create, edit,
cancel) should use this one serializer so all pages see the same shape and the
same `can_edit` / `can_cancel` meaning. Pass `request` in the serializer
context; `today` is optional and defaults to the Hong Kong business date.
"""

from django.utils import timezone
from rest_framework import serializers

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