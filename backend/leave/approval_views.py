"""Approver-only approval queue and decisions (api_contract.md; ticket #15).

Both endpoints use IsApprover, so Staff are refused with 403 before any record
is looked up, and the Approver may decide their own applications. Every
response, errors included, is `no-store`.
"""

from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsApprover

from . import decisions, queries
from .output_serializers import LeaveWithApplicantSerializer
from .read_views import NoStoreMixin


class StrictCharField(serializers.CharField):
    """Accept only JSON strings.

    DRF's CharField quietly turns a number into text (123 becomes "123"), which
    would let a malformed request through as a valid comment.
    """

    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class DecisionSerializer(serializers.Serializer):
    """The only writable fields. Anything else in the body is ignored."""

    decision = serializers.ChoiceField(choices=("APPROVED", "REJECTED"))
    comment = StrictCharField(default="", allow_blank=True, max_length=1000)
    reviewed_updated_at = serializers.DateTimeField()


class ApprovalQueueView(NoStoreMixin, APIView):
    """GET /api/approvals/: every Pending application, earliest start first.

    Includes the Approver's own. Uses the same Pending definition as the
    dashboard count, so the two always agree.
    """

    permission_classes = [IsApprover]

    def get(self, request):
        context = {"request": request, "today": timezone.localdate()}
        items = LeaveWithApplicantSerializer(
            queries.pending_applications(), many=True, context=context
        ).data
        return Response({"data": {"items": items}})


class DecisionView(NoStoreMixin, APIView):
    """POST /api/leave-applications/{id}/decision/: approve or reject."""

    permission_classes = [IsApprover]

    def post(self, request, pk):
        body = DecisionSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        leave = decisions.decide(
            pk,
            body.validated_data["decision"],
            body.validated_data["comment"],
            body.validated_data["reviewed_updated_at"],
        )
        context = {"request": request, "today": timezone.localdate()}
        return Response({"data": LeaveWithApplicantSerializer(leave, context=context).data})