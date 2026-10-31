from django.urls import include, path, re_path

from core.views import api_not_found, frontend

urlpatterns = [
    path("api/", include("core.urls")),
    path("api/auth/", include("accounts.urls")),
    # Unmatched /api paths return the shared JSON error instead of HTML.
    re_path(r"^api(?:/.*)?$", api_not_found),
    re_path(r"^(?P<path>.*)$", frontend),
]
