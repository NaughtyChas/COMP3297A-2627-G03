from django.urls import include, path, re_path

from core.views import api_not_found, frontend

urlpatterns = [
    path("api/", include("core.urls")),
    path("api/auth/", include("accounts.urls")),
    path("api/accounts/", include("accounts.account_urls")),
    path("api/leave-applications/", include("leave.urls")),
    path("api/", include("leave.read_urls")),
    # Unmatched /api paths return the shared JSON error instead of HTML.
    re_path(r"^api(?:/.*)?$", api_not_found),
    re_path(r"^(?P<path>.*)$", frontend),
]
