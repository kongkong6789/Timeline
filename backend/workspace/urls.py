from django.urls import path

from .views import delivery_attachment, workspace

urlpatterns = [
    path("api/workspace/", workspace),
    path("api/workspace/attachments/<uuid:attachment_id>/", delivery_attachment),
]
