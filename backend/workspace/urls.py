from .version_api import history
from django.urls import path

from .auth import issue_reset, reset_password, auth_account, auth_accounts, auth_default_accounts, auth_login, auth_logout, auth_password, auth_setup, auth_status
from .views import authorize_export, delivery_attachment, workspace
from .history_api import history_list, history_detail, history_restore

urlpatterns = [
    path("api/workspace/history/", history),
    path("api/auth/status/", auth_status),
    path("api/auth/setup/", auth_setup),
    path("api/auth/reset/", reset_password),
    path("api/auth/accounts/<uuid:account_id>/reset/", issue_reset),
    path("api/auth/login/", auth_login),
    path("api/auth/logout/", auth_logout),
    path("api/auth/password/", auth_password),
    path("api/auth/accounts/", auth_accounts),
    path("api/auth/accounts/defaults/", auth_default_accounts),
    path("api/auth/accounts/<uuid:account_id>/", auth_account),
    path("api/workspace/", workspace),
    path("api/workspace/export/", authorize_export),
    path("api/workspace/attachments/<uuid:attachment_id>/", delivery_attachment),
    path("api/history/", history_list),
    path("api/history/<int:entry_id>/", history_detail),
    path("api/history/<int:entry_id>/restore/", history_restore),
]
