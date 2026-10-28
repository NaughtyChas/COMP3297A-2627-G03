from pathlib import PurePosixPath

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import DatabaseError
from django.http import FileResponse, Http404, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.http import require_safe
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


@require_safe
def frontend(request, path=""):
    """Serve SPA navigation; missing assets must remain real 404 responses."""
    if path.split("/", 1)[0] in {"static", "assets"} or any(
        "." in part for part in PurePosixPath(path).parts
    ):
        raise Http404
    try:
        index = (settings.STATIC_ROOT / "index.html").open("rb")
    except FileNotFoundError:
        raise Http404("Build the frontend and run collectstatic before deployment.")
    response = FileResponse(index, content_type="text/html")
    # Revalidate navigation after upgrades so it references the current assets.
    response["Cache-Control"] = "no-cache"
    return response
