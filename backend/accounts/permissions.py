"""Reusable access checks for every feature that needs identity or a role.

Usage in a view:

    permission_classes = [IsApprover]            # Approver-only endpoint
    permission_classes = [IsAuthenticated]       # any signed-in user (default)
    permission_classes = [IsOwner]               # object-level ownership
    owner_field = "applicant"                    # FK name on the object (default)

Unauthenticated requests make DRF raise NotAuthenticated (403
`not_authenticated` under session auth). Signed-in users who fail a check
get PermissionDenied (403 `permission_denied`).
"""

from rest_framework.permissions import BasePermission

from .models import User


def is_signed_in(user):
    return bool(user and user.is_authenticated)


class IsApprover(BasePermission):
    """Only the Approver. The Approver also keeps all Staff abilities."""

    message = "Only the Approver can do this."

    def has_permission(self, request, view):
        user = request.user
        return is_signed_in(user) and user.role == User.Role.APPROVER


class IsOwner(BasePermission):
    """The object belongs to the signed-in user.

    The view names the owner foreign key with `owner_field` (default
    "applicant"). Comparing `<field>_id` avoids loading the related user.
    List endpoints must still filter their queryset to the current user;
    this class only guards single objects.
    """

    message = "You can only access your own records."

    def has_permission(self, request, view):
        return is_signed_in(request.user)

    def has_object_permission(self, request, view, obj):
        field = getattr(view, "owner_field", "applicant")
        return getattr(obj, f"{field}_id", None) == request.user.pk