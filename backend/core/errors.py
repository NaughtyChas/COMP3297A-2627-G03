"""One JSON error envelope for DRF, CSRF middleware and database contention."""

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import OperationalError
from django.http import JsonResponse
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.serializers import as_serializer_error
from rest_framework.views import exception_handler as drf_exception_handler


class ApiProblem(exceptions.APIException):
    def __init__(self, code, message, status=400):
        self.status_code = status
        super().__init__(message, code=code)


def error_body(code, message, fields=None):
    return {"error": {"code": code, "message": message, "fields": fields or {}}}


def csrf_failure(request, reason=""):
    return JsonResponse(
        error_body("csrf_failed", "Refresh the page and try again."), status=403
    )


def exception_handler(exc, context):
    if isinstance(exc, OperationalError) and "locked" in str(exc).lower():
        return Response(
            error_body("database_busy", "The service is busy. Please try again."),
            status=503,
        )
    # Model full_clean() raises Django's ValidationError; report it like DRF's.
    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(as_serializer_error(exc))
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, exceptions.ValidationError):
        response.data = error_body(
            "validation_error", "Check the submitted fields.", response.data
        )
    else:
        detail = response.data.get("detail", "The request could not be completed.")
        code = getattr(detail, "code", getattr(exc, "default_code", "request_failed"))
        if str(detail).startswith("CSRF Failed:"):
            code, detail = "csrf_failed", "Refresh the page and try again."
        response.data = error_body(str(code), str(detail))
    return response
