"""Reusable access checks for every feature that needs identity or a role.

Usage in a view:

    permission_classes = [IsApprover]            # Approver-only endpoint
    permission_classes = [IsAuthenticated]       # any signed-in user (default)
    permission_classes = [IsOwner]               # object-level ownership
    owner_field = "applicant"                    # FK name on the object (default)

Unauthenticated requests make DRF raise NotAuthenticated (403
`not_authenticated` under session auth). Signed-in users who fail a check
get PermissionDenied (403 `permission_denied`).

IsOwner checks one object at a time. DRF runs it from get_object() in generic
views; a plain APIView must call self.check_object_permissions(request, obj).
It never filters a list, so list views must still filter their queryset by
request.user.
"""

from rest_framework.permissions import BasePermission

from .models import User


def is_signed_in(user):
    return bool(user and user.is_authenticated and user.is_active)


class IsApprover(BasePermission):
    # Only the Approver. The Approver also keeps all Staff abilities.

    message = "Only the Approver can do this."

    def has_permission(self, request, view):
        user = request.user
        return is_signed_in(user) and user.role == User.Role.APPROVER


class IsOwner(BasePermission):
    # The object belongs to the signed-in user.

    message = "You can only access your own records."

    def has_permission(self, request, view):
        return is_signed_in(request.user)

    def has_object_permission(self, request, view, obj):
        field = getattr(view, "owner_field", "applicant")
        return getattr(obj, f"{field}_id", None) == request.user.pk
