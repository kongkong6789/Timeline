"""历史版本接口：列表 / 详情 / 还原。

GET  /api/history/?type=project|total&id=<项目id>[&limit=60]   列表（按时间倒序）
GET  /api/history/<entry_id>/                                  详情（带该版本完整快照 + 上一版 id）
POST /api/history/<entry_id>/restore/                          还原到该版本（写回当前工作区 + 记一条「还原」历史）
"""
from __future__ import annotations

import copy
import json

from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from . import access
from .auth import require_account
from .history import record_changes, serialize, snapshot_of_history
from .models import Workspace, WorkspaceHistory
from .views import valid_payload


@ensure_csrf_cookie
@require_http_methods(["GET"])
def history_list(request):
    account, error = require_account(request)
    if error:
        return error
    entity_type = request.GET.get("type", "")
    entity_id = request.GET.get("id", "")
    if entity_type not in ("project", "total") or not entity_id:
        return JsonResponse({"error": "缺少 type（project/total）或项目 id。"}, status=400)
    kind = "projects" if entity_type == "project" else "total_timeline"
    if not access.history_allowed(Workspace.objects.get(pk=1), account, kind, entity_id):
        return access.denied()
    query = WorkspaceHistory.objects.filter(entity_type=entity_type, entity_id=entity_id)
    total = query.count()
    try:
        limit = max(1, min(200, int(request.GET.get("limit", "60"))))
    except ValueError:
        limit = 60
    entries = list(query.order_by("-created_at", "-id")[:limit])
    response = JsonResponse({
        "entityType": entity_type, "entityId": entity_id, "total": total,
        "entries": [serialize(entry) for entry in entries],
    })
    response["Cache-Control"] = "no-store"
    return response


@require_http_methods(["GET"])
def history_detail(request, entry_id):
    account, error = require_account(request)
    if error:
        return error
    entry = WorkspaceHistory.objects.filter(pk=entry_id).first()
    if entry is None:
        return JsonResponse({"error": "历史版本不存在。"}, status=404)
    kind = "projects" if entry.entity_type == "project" else "total_timeline"
    if not access.history_allowed(Workspace.objects.get(pk=1), account, kind, entry.entity_id):
        return access.denied()
    data = serialize(entry)
    data["snapshot"] = snapshot_of_history(entry)
    record = Workspace.objects.filter(pk=1).first()
    if record is not None:
        items = record.projects if entry.entity_type == "project" else record.total_timeline
        data["currentSnapshot"] = next((i for i in items if i.get("id") == entry.entity_id), None)
    else:
        data["currentSnapshot"] = None
    previous = (WorkspaceHistory.objects
                .filter(entity_type=entry.entity_type, entity_id=entry.entity_id,
                        created_at__lt=entry.created_at).order_by("-created_at", "-id").first())
    data["previousId"] = previous.id if previous else None
    return JsonResponse(data)


@require_http_methods(["POST"])
def history_restore(request, entry_id):
    account, error = require_account(request)
    if error:
        return error
    entry = WorkspaceHistory.objects.filter(pk=entry_id).first()
    if entry is None:
        return JsonResponse({"error": "历史版本不存在。"}, status=404)
    record = Workspace.objects.get(pk=1)
    kind = "projects" if entry.entity_type == "project" else "total_timeline"
    if not access.history_allowed(record, account, kind, entry.entity_id, True):
        return access.denied()
    snapshot = snapshot_of_history(entry)
    if snapshot is None:
        return JsonResponse({"error": "这个版本是删除记录，没有可还原的内容。"}, status=400)

    actor = (account.display_name or account.username or "") if account else ""
    before_projects = copy.deepcopy(record.projects)
    before_totals = copy.deepcopy(record.total_timeline)
    projects = copy.deepcopy(record.projects)
    totals = copy.deepcopy(record.total_timeline)
    if entry.entity_type == "project":
        idx = next((i for i, p in enumerate(projects) if p["id"] == entry.entity_id), None)
        if idx is None:
            projects.append(snapshot)
        else:
            projects[idx] = snapshot
    else:
        idx = next((i for i, t in enumerate(totals) if t["id"] == entry.entity_id), None)
        if idx is None:
            totals.append(snapshot)
        else:
            totals[idx] = snapshot

    payload = {"revision": record.revision, "projects": projects,
               "permissions": record.permissions, "totalTimeline": totals, "people": record.people}
    if not valid_payload(payload):
        return JsonResponse({"error": "该版本数据已不合法，无法还原。"}, status=400)

    with transaction.atomic():
        locked = Workspace.objects.select_for_update().get(pk=1)
        if locked.revision != record.revision:
            return JsonResponse({"error": "数据已更新，请刷新后重试"}, status=409)
        locked.projects = projects
        locked.total_timeline = totals
        locked.revision += 1
        locked.save(update_fields=["projects", "total_timeline", "revision"])
        record_changes(
            actor,
            before_projects=before_projects, after_projects=projects,
            before_totals=before_totals, after_totals=totals,
            action="还原", source="restore",
            target={"entity_id": entry.entity_id, "restore_from": str(entry.id)},
        )
    response = JsonResponse({"ok": True, "revision": record.revision + 1, "restoredFrom": entry.id})
    response["Cache-Control"] = "no-store"
    return response
