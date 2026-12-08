from django.urls import path

from .views import workspace

urlpatterns = [path("api/workspace/", workspace)]
