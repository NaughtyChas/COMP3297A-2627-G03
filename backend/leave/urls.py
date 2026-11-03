from django.urls import path

from . import views

urlpatterns = [
    path(
        "",
        views.LeaveApplicationListCreateView.as_view(),
        name="leave-application-list-create",
    ),
]
