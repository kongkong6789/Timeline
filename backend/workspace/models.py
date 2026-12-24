import uuid

from django.db import models


class Workspace(models.Model):
    revision = models.PositiveIntegerField(default=0)
    projects = models.JSONField(default=list)
    permissions = models.JSONField(default=dict)
    total_timeline = models.JSONField(default=list)
    people = models.JSONField(default=list)


class DeliveryAttachment(models.Model):
    id = models.UUIDField(primary_key=True, editable=False)
    name = models.CharField(max_length=255)
    content = models.BinaryField()


class Account(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=32, unique=True)
    password_hash = models.CharField(max_length=128)
    display_name = models.CharField(max_length=80)
    person_id = models.CharField(max_length=64, blank=True, default="")
    role = models.CharField(max_length=16, default="member")
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)


class WorkspaceHistory(models.Model):
    """项目/总TIMELINE 的历史版本（每次保存记一条，见 history.py）。"""
    entity_type = models.CharField(max_length=16)      # project | total
    entity_id = models.CharField(max_length=200)
    name = models.CharField(max_length=200, default="")
    actor = models.CharField(max_length=80, default="")
    action = models.CharField(max_length=16, default="编辑")   # 编辑 / 新增 / 删除 / 还原
    summary = models.TextField(default="")
    after = models.JSONField(null=True, blank=True)
    source = models.CharField(max_length=16, default="web")    # web | cli | mcp
    changes = models.PositiveIntegerField(default=1)
    restore_from = models.CharField(max_length=32, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["entity_type", "entity_id", "created_at"]),
        ]
        ordering = ["-created_at", "-id"]


class LoginSession(models.Model):
    token_hash = models.CharField(max_length=64, unique=True)
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="sessions")
    expires_at = models.DateTimeField()
