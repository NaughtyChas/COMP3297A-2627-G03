from django.urls import path

from . import read_views

# Mounted under /api/. When B02.2 (POST /leave-applications/) and B03.1
# (PATCH /leave-applications/{id}/) merge, each of these two paths needs ONE
# view class that handles every method, because Django routes by path only.
urlpatterns = [
    path("dashboard/", read_views.DashboardView.as_view(), name="dashboard"),
    path("leave-applications/", read_views.LeaveHistoryView.as_view(), name="leave-history"),
    path(
        "leave-applications/<int:pk>/",
        read_views.LeaveDetailView.as_view(),
        name="leave-detail",
    ),
    path("staff-leave/", read_views.StaffLeaveView.as_view(), name="staff-leave"),
]