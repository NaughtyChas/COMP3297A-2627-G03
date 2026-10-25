from django.contrib.auth import get_user_model
from django.db import DatabaseError
from django.http import JsonResponse
from django.middleware.csrf import get_token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.errors import error_body


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    """Check the real database and account schema without returning private data."""
    try:
        get_user_model().objects.exists()
    except DatabaseError:
        return Response(
            error_body("not_ready", "The service is not ready."), status=503
        )
    return Response({"data": {"status": "ok"}})


@api_view(["GET"])
@permission_classes([AllowAny])
def csrf(request):
    response = Response({"data": {"csrf_token": get_token(request)}})
    response["Cache-Control"] = "no-store"
    return response


def api_not_found(request):
    return JsonResponse(
        error_body("not_found", "The requested API endpoint does not exist."),
        status=404,
    )
