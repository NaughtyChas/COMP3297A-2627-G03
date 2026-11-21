"""Leave application endpoints.

POST   /api/leave-applications/              — submit (#11)
PATCH  /api/leave-applications/{id}/         — edit own Pending (#13)
POST   /api/leave-applications/{id}/cancel/  — cancel own / Approver cancel (#14, #72)
"""

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsOwner
from core.errors import ApiProblem
from core.transactions import business_write

from .automatic_approval import automatic_status
from .eligibility import can_cancel
from .models import LeaveApplication
from .serializers import LeaveApplicationSerializer
from .read_views import LeaveDetailView, LeaveHistoryView, NoStoreMixin
from .states import APPROVED_STATUSES, Status


class LeaveApplicationListCreateView(LeaveHistoryView):

    def post(self, request):
        with business_write():
            serializer = LeaveApplicationSerializer(
                data=request.data, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            decision = automatic_status(
                applicant=request.user,
                leave_type=data["type"],
                start_date=data["start_date"],
                end_date=data["end_date"],
                days=data["days"],
            )
            serializer.save(applicant=request.user, status=decision)
        return Response({"data": serializer.data}, status=status.HTTP_201_CREATED)


class LeaveApplicationDetailView(LeaveDetailView):
    permission_classes = [IsOwner]
    owner_field = "applicant"

    def patch(self, request, pk):
        with business_write():
            app = get_object_or_404(LeaveApplication, pk=pk)
            self.check_object_permissions(request, app)
            if app.status != LeaveApplication.Status.PENDING:
                raise ApiProblem(
                    "state_conflict",
                    "Only pending applications can be edited.",
                    status=409,
                )
            serializer = LeaveApplicationSerializer(
                app, data=request.data, partial=True, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            decision = automatic_status(
                applicant=app.applicant,
                leave_type=data.get("type", app.type),
                start_date=data.get("start_date", app.start_date),
                end_date=data.get("end_date", app.end_date),
                days=data["days"],
            )
            serializer.save(status=decision)
        return Response({"data": serializer.data})


class LeaveApplicationCancelView(NoStoreMixin, APIView):

    def post(self, request, pk):
        with business_write():
            app = get_object_or_404(LeaveApplication, pk=pk)
            is_owner = app.applicant_id == request.user.pk
            is_approver = getattr(request.user, "role", None) == User.Role.APPROVER

            if not is_owner and not is_approver:
                raise PermissionDenied("You can only cancel your own records.")

            if not is_owner and is_approver:
                if app.status == Status.AUTO_APPROVED:
                    if app.start_date <= timezone.localdate():
                        raise ApiProblem(
                            "state_conflict",
                            "This application cannot be cancelled.",
                            status=409,
                        )
                elif app.status in (Status.REJECTED, Status.CANCELLED):
                    raise ApiProblem(
                        "state_conflict",
                        "This application cannot be cancelled.",
                        status=409,
                    )
                else:
                    raise PermissionDenied(
                        "The Approver may only cancel another person's auto-approved leave."
                    )
            elif is_owner:
                if not can_cancel(app, request.user, timezone.localdate()):
                    raise ApiProblem(
                        "state_conflict",
                        "This application cannot be cancelled.",
                        status=409,
                    )

            app.status = LeaveApplication.Status.CANCELLED
            app.save()
        serializer = LeaveApplicationSerializer(app, context={"request": request})
        return Response({"data": serializer.data})
