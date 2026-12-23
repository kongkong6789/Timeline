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


class LoginSession(models.Model):
    token_hash = models.CharField(max_length=64, unique=True)
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="sessions")
    expires_at = models.DateTimeField()
