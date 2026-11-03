"""Leave application submission endpoint (#11).

GET (own history, #17) and the edit/cancel actions (#13/#14) extend this
same `/leave-applications/` path in their own tickets.
"""

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from core.transactions import business_write

from .serializers import LeaveApplicationSerializer


class LeaveApplicationListCreateView(APIView):
    """POST /api/leave-applications/ — create the signed-in user's Pending application."""

    def post(self, request):
        with business_write():
            # Validation (overlap/quota reads) and the save must happen inside
            # the same transaction, so is_valid() runs in here rather than
            # before business_write() opens its SQLite IMMEDIATE lock.
            serializer = LeaveApplicationSerializer(
                data=request.data, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            # The signed-in user is always the applicant; the client cannot
            # submit on another person's behalf regardless of request body.
            serializer.save(applicant=request.user)
        return Response({"data": serializer.data}, status=status.HTTP_201_CREATED)
