from django.urls import path

from . import accounts_view

urlpatterns = [
    path("", accounts_view.AccountListCreateView.as_view(), name="account-list"),
    path(
        "<int:pk>/",
        accounts_view.AccountDetailView.as_view(),
        name="account-detail",
    ),
]