from django.urls import path

from . import approval_views, read_views, views

# Mounted under /api/. When B02.2 (POST /leave-applications/) and B03.1
# (PATCH /leave-applications/{id}/) merge, each of these two paths needs ONE
# view class that handles every method, because Django routes by path only.
urlpatterns = [
    path("dashboard/", read_views.DashboardView.as_view(), name="dashboard"),
    path(
        "leave-applications/",
        views.LeaveApplicationListCreateView.as_view(),
        name="leave-history",
    ),
    path(
        "leave-applications/<int:pk>/",
        views.LeaveApplicationDetailView.as_view(),
        name="leave-detail",
    ),
    path(
        "leave-applications/<int:pk>/cancel/",
        views.LeaveApplicationCancelView.as_view(),
        name="leave-application-cancel",
    ),
    path("staff-leave/", read_views.StaffLeaveView.as_view(), name="staff-leave"),
    path("approvals/", approval_views.ApprovalQueueView.as_view(), name="approvals"),
    path(
        "leave-applications/<int:pk>/decision/",
        approval_views.DecisionView.as_view(),
        name="leave-decision",
    ),
]