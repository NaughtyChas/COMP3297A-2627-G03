"""Approver-only account management.

Access: every endpoint here uses IsApprover. The Approver is also a Staff
member, so they appear in the list and can edit their own account.

Only GET, POST and PATCH exist. There is no PUT and no DELETE, and role and
entitlements are never writable, so the API cannot remove or add an Approver.
"""

from django.contrib.auth import update_session_auth_hash
from django.db.models.functions import Lower
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .account_serializers import AccountSerializer, AccountWriteSerializer
from .models import User
from .permissions import IsApprover
from .views import no_store


class AccountListCreateView(APIView):
    """GET /api/accounts/ lists accounts; POST creates a Staff account."""

    permission_classes = [IsApprover]

    def get(self, request):
        accounts = User.objects.order_by(Lower("name"), "id")
        items = AccountSerializer(accounts, many=True).data
        return no_store(Response({"data": {"items": items}}))

    def post(self, request):
        serializer = AccountWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return no_store(
            Response({"data": AccountSerializer(user).data}, status=status.HTTP_201_CREATED)
        )


class AccountDetailView(APIView):
    """GET /api/accounts/{id}/ shows one account; PATCH edits it."""

    permission_classes = [IsApprover]

    def get(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        return no_store(Response({"data": AccountSerializer(user).data}))

    def patch(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        serializer = AccountWriteSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        password_changed = "password" in serializer.validated_data
        user = serializer.save()
        if password_changed and user.pk == request.user.pk:
            # A password change invalidates the account's sessions. Keep the
            # Approver signed in when they change their own password; other
            # people's sessions end, which is intended after a reset.
            update_session_auth_hash(request, user)
        return no_store(Response({"data": AccountSerializer(user).data}))
