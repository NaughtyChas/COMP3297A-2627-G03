"""Leave application endpoints.

POST   /api/leave-applications/              — submit (#11)
PATCH  /api/leave-applications/{id}/         — edit own Pending (#13)
POST   /api/leave-applications/{id}/cancel/  — cancel own Pending (#13) / Approved (#14)
"""

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsOwner
from core.errors import ApiProblem
from core.transactions import business_write

from .automatic_approval import automatic_status
from .eligibility import can_cancel
from .models import LeaveApplication
from .serializers import LeaveApplicationSerializer
from .read_views import LeaveDetailView, LeaveHistoryView, NoStoreMixin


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
            app = get_object_or_404(LeaveApplication, pk=pk)     # ← was self.get_object()
            self.check_object_permissions(request, app)          # ← was implicit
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
    permission_classes = [IsOwner]
    owner_field = "applicant"

    def post(self, request, pk):
        with business_write():
            app = get_object_or_404(LeaveApplication, pk=pk)
            self.check_object_permissions(request, app)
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
