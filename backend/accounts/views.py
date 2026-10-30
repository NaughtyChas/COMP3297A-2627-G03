"""Sign-in, current-user and sign-out endpoints (api_contract.md, /api/auth/)."""

from django.contrib.auth import authenticate, login, logout
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import CurrentUserSerializer, LoginSerializer
from .throttles import LoginRateThrottle


def no_store(response):
    """Private account data must never be cached."""
    response["Cache-Control"] = "no-store"
    return response


def error_response(code, message, http_status):
    return Response(
        {"error": {"code": code, "message": message, "fields": {}}},
        status=http_status,
    )


class LoginView(APIView):
    """POST /api/auth/login/ — public, but CSRF-protected.

    DRF only checks CSRF for requests that already carry a session, so a
    sign-in request must be checked explicitly.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        SessionAuthentication().enforce_csrf(request)

        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # ModelBackend looks the account up case-insensitively via
        # UserManager.get_by_natural_key and rejects inactive accounts.
        user = authenticate(
            request,
            username=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
        )
        if user is None:
            # Same response for unknown email and wrong password.
            return no_store(
                error_response(
                    "invalid_credentials",
                    "The email or password is incorrect.",
                    status.HTTP_401_UNAUTHORIZED,
                )
            )

        login(request, user)  # also rotates the session key and CSRF secret
        return no_store(Response({"data": CurrentUserSerializer(user).data}))


class MeView(APIView):
    """GET /api/auth/me/ — any signed-in user (default DRF permissions)."""

    def get(self, request):
        return no_store(Response({"data": CurrentUserSerializer(request.user).data}))


class LogoutView(APIView):
    """POST /api/auth/logout/ — CSRF-protected; 204 even if already signed out."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        SessionAuthentication().enforce_csrf(request)
        logout(request)  # flushes the session; the cookie is expired
        return no_store(Response(status=status.HTTP_204_NO_CONTENT))