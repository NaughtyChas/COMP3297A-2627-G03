"""Read-only leave endpoints: the personal dashboard, leave history and one
leave record (#17), and the Approver's staff records by date (#18)
(api_contract.md).

Access: any signed-in user sees only their own figures and records, including
the Approver. Other people's records are never sent for the browser to filter.
Every response from these planned endpoints, errors included, is `no-store`.
"""

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.account_serializers import StrictDateField
from accounts.models import User
from accounts.permissions import IsApprover, IsOwner

from . import accounting, queries
from .models import LeaveApplication
from .output_serializers import LeaveSerializer, LeaveWithApplicantSerializer


class NoStoreMixin:
    """Add `Cache-Control: no-store` to every response, including errors.

    `finalize_response` runs for successes and for responses built from
    exceptions (403, 404, 405, CSRF and parse errors), so one hook covers all.
    """

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


class DashboardView(NoStoreMixin, APIView):
    """GET /api/dashboard/: the viewer's annual balance and sick days taken.

    Only the Approver also gets `pending_application_count`; for Staff the key
    is omitted, not null.
    """

    def get(self, request):
        user = request.user
        today = timezone.localdate()
        data = {
            "business_date": today.isoformat(),
            "year": today.year,
            "annual_leave_quota": user.annual_leave_quota,
            "annual_leave_balance": accounting.annual_balance(user, today.year),
            "sick_days_taken": accounting.sick_days_taken(user, today.year, today),
        }
        if user.role == User.Role.APPROVER:
            data["pending_application_count"] = accounting.pending_application_count()
        return Response({"data": data})


class LeaveHistoryView(NoStoreMixin, APIView):
    """GET /api/leave-applications/: the viewer's own history.

    All stored statuses and years, Cancelled included, newest created first.
    Query parameters are ignored, so they cannot widen what the viewer sees.
    """

    def get(self, request):
        leaves = LeaveApplication.objects.filter(applicant=request.user).order_by(
            "-created_at", "-id"
        )
        context = {"request": request, "today": timezone.localdate()}
        items = LeaveSerializer(leaves, many=True, context=context).data
        return Response({"data": {"items": items}})


class LeaveDetailView(NoStoreMixin, APIView):
    """GET /api/leave-applications/{id}/: one of the viewer's own records.

    The record is looked up first, so a missing id is 404 and someone else's
    record is 403 `permission_denied`, including for the Approver.
    """

    permission_classes = [IsOwner]
    owner_field = "applicant"

    def get(self, request, pk):
        leave = get_object_or_404(LeaveApplication, pk=pk)
        self.check_object_permissions(request, leave)
        context = {"request": request, "today": timezone.localdate()}
        return Response({"data": LeaveSerializer(leave, context=context).data})


class StaffLeaveQuerySerializer(serializers.Serializer):
    date = StrictDateField()


class StaffLeaveView(NoStoreMixin, APIView):
    """GET /api/staff-leave/?date=YYYY-MM-DD: every application covering a date.

    Approver only. The Approver's own applications are included, and every
    stored status is returned (a team default, see the contract), so this is
    not an Approved-only attendance list. Staff and anonymous requests are
    refused before the date is looked at.
    """

    permission_classes = [IsApprover]

    def get(self, request):
        day = self.parse_date(request.query_params)
        context = {"request": request, "today": timezone.localdate()}
        items = LeaveWithApplicantSerializer(
            queries.applications_covering(day), many=True, context=context
        ).data
        return Response({"data": {"date": day.isoformat(), "items": items}})

    @staticmethod
    def parse_date(params):
        """Exactly one nonblank, real YYYY-MM-DD value; anything else is a 400
        on `date`. Other query parameters are ignored."""
        values = params.getlist("date")
        if len(values) != 1:
            raise serializers.ValidationError(
                {"date": ["Provide exactly one date in YYYY-MM-DD format."]}
            )
        query = StaffLeaveQuerySerializer(data={"date": values[0]})
        query.is_valid(raise_exception=True)
        return query.validated_data["date"]