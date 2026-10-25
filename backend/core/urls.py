from django.urls import path

from core import views

urlpatterns = [path("health/", views.health), path("csrf/", views.csrf)]
