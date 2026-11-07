"""Leave application serializer skeleton (#10).

validate() hooks the reusable rules from leave.rules so creation (#11) and
pending-item editing (#13) share one check. This ticket does not implement
create()/update(); persistence must happen inside core.transactions.business_write()
together with the balance effect, per #11/#13.
"""

from django.utils import timezone
from rest_framework import serializers

from accounts.account_serializers import StrictDateField

from . import rules
from .models import LeaveApplication


class LeaveApplicationSerializer(serializers.ModelSerializer):
    start_date = StrictDateField()
    end_date = StrictDateField()
    can_edit = serializers.SerializerMethodField()
    can_cancel = serializers.SerializerMethodField()

    class Meta:
        model = LeaveApplication
        fields = [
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
        ]
        read_only_fields = [
            "id",
            "applicant",
            "days",
            "status",
            "approval_comment",
            "created_at",
            "updated_at",
        ]

    def get_can_edit(self, obj):
        request = self.context.get("request")
        if not request or not request.user:
            return False
        return obj.status == LeaveApplication.Status.PENDING and obj.applicant_id == request.user.pk

    def get_can_cancel(self, obj):
        request = self.context.get("request")
        if not request or not request.user:
            return False
        if obj.applicant_id != request.user.pk:
            return False
        if obj.status == LeaveApplication.Status.PENDING:
            return True
        if obj.status == LeaveApplication.Status.APPROVED:
            return obj.start_date > timezone.localdate()
        return False

    def validate(self, attrs):
        request = self.context.get("request")
        applicant = request.user if request else getattr(self.instance, "applicant", None)
        leave_type = attrs.get("type", getattr(self.instance, "type", None))
        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))
        reason = attrs.get("reason", getattr(self.instance, "reason", ""))
        exclude_pk = self.instance.pk if self.instance else None

        # days is derived, not client-supplied; validate_application() returns
        # the authoritative count for the caller to persist.
        attrs["days"] = rules.validate_application(
            applicant=applicant,
            leave_type=leave_type,
            start_date=start_date,
            end_date=end_date,
            reason=reason,
            exclude_pk=exclude_pk,
        )
        return attrs
