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

from .models import LeaveApplication
from .serializers import LeaveApplicationSerializer
from .read_views import LeaveDetailView, LeaveHistoryView


class NoStoreMixin:
    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


class LeaveApplicationListCreateView(NoStoreMixin, LeaveHistoryView):

    def post(self, request):
        with business_write():
            serializer = LeaveApplicationSerializer(
                data=request.data, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            serializer.save(applicant=request.user)
        return Response({"data": serializer.data}, status=status.HTTP_201_CREATED)


class LeaveApplicationDetailView(NoStoreMixin, LeaveDetailView):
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
            serializer.save()
        return Response({"data": serializer.data})


class LeaveApplicationCancelView(NoStoreMixin, APIView):
    permission_classes = [IsOwner]
    owner_field = "applicant"

    def post(self, request, pk):
        with business_write():
            app = get_object_or_404(LeaveApplication, pk=pk)
            self.check_object_permissions(request, app)
            if app.status == LeaveApplication.Status.PENDING:
                pass
            elif app.status == LeaveApplication.Status.APPROVED:
                if app.start_date <= timezone.localdate():
                    raise ApiProblem(
                        "state_conflict",
                        "Approved leave can only be cancelled before it starts.",
                        status=409,
                    )
            else:
                raise ApiProblem(
                    "state_conflict",
                    "This application cannot be cancelled.",
                    status=409,
                )
            app.status = LeaveApplication.Status.CANCELLED
            app.save()
        serializer = LeaveApplicationSerializer(app, context={"request": request})
        return Response({"data": serializer.data})
