from django.urls import path

from . import views

urlpatterns = [
    path(
        "",
        views.LeaveApplicationListCreateView.as_view(),
        name="leave-application-list-create",
    ),
    path(
        "<int:pk>/",
        views.LeaveApplicationDetailView.as_view(),
        name="leave-application-detail",
    ),
    path(
        "<int:pk>/cancel/",
        views.LeaveApplicationCancelView.as_view(),
        name="leave-application-cancel",
    ),
]
