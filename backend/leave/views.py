"""Leave application endpoints."""

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from core.transactions import business_write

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

class LeaveApplicationDetailView(LeaveDetailView):
    # get() inherited -> detail payload
    # def patch(...) added when B03.1 lands
    ...
