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
