from django.db import models


class Workspace(models.Model):
    revision = models.PositiveIntegerField(default=0)
    projects = models.JSONField(default=list)
    permissions = models.JSONField(default=dict)
