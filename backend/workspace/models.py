import uuid

from django.db import models, transaction


class Workspace(models.Model):
    revision = models.PositiveIntegerField(default=0)
    projects = models.JSONField(default=list)
    permissions = models.JSONField(default=dict)
    total_timeline = models.JSONField(default=list)
    people = models.JSONField(default=list)


    @transaction.atomic
    def save(self, *args, **kwargs):
        previous = Workspace.objects.select_for_update().filter(pk=self.pk).first() if self.pk else None
        super().save(*args, **kwargs)
        record_changes(previous, self)


class DeliveryAttachment(models.Model):
    id = models.UUIDField(primary_key=True, editable=False)
    name = models.CharField(max_length=255)
    content = models.BinaryField()


class Account(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=32, unique=True)
    reset_digest = models.CharField(max_length=64, blank=True, default="")
    reset_until = models.DateTimeField(null=True, blank=True)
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

class ReminderSent(models.Model):
    day = models.DateField()
    fingerprint = models.CharField(max_length=64)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["day", "fingerprint"], name="daily_delivery_notice")]

class TimelineVersion(models.Model):
    kind = models.CharField(max_length=16)
    project_key = models.TextField()
    revision = models.PositiveIntegerField()
    created = models.DateTimeField(auto_now_add=True)
    snapshot = models.JSONField()
    files = models.ManyToManyField(DeliveryAttachment, related_name="versions")


def record_changes(before, after):
    for kind in ("projects", "total_timeline"):
        previous = {p["id"]: p for p in getattr(before, kind, [])}
        for project in getattr(after, kind):
            if project == previous.get(project["id"]):
                continue
            version = TimelineVersion.objects.create(
                kind=kind, project_key=project["id"], revision=after.revision, snapshot=project)
            if kind == "projects":
                ids = [f["id"] for t in project["tasks"] for f in t.get("deliveryAttachments", []) if f.get("id")]
                if ids:
                    version.files.add(*ids)
