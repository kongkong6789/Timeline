from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from . import access
from .auth import require_account, read_json
from .models import Workspace, TimelineVersion


@never_cache
@require_http_methods(["GET", "POST"])
@transaction.atomic
def history(request):
    account, error = require_account(request)
    if error:
        return error
    kind = request.GET.get("kind")
    key = request.GET.get("project")
    if kind not in ("projects", "total_timeline") or not key:
        return JsonResponse({"error": "请选择项目"}, status=400)
    restore = request.method == "POST"
    query = Workspace.objects.select_for_update() if restore else Workspace.objects
    record = query.get(pk=1)
    if not access.history_allowed(record, account, kind, key, restore):
        return access.denied()
    projects = getattr(record, kind)
    index = next((i for i, p in enumerate(projects) if p["id"] == key), None)
    if index is None:
        return JsonResponse({"error": "项目已不存在，请刷新"}, status=404)
    versions = TimelineVersion.objects.filter(kind=kind, project_key=key).order_by("-pk")
    version_id = request.GET.get("version")
    if not version_id and not restore:
        return JsonResponse({"versions": list(versions.values("id", "created", "revision"))})
    version = versions.filter(pk=version_id).first() if version_id and version_id.isdecimal() and len(version_id)<19 else None
    if not version or version.snapshot["id"] != key:
        return JsonResponse({"error": "未找到此版本"}, status=404)
    project = version.snapshot
    if not restore:
        return JsonResponse({"project": project, "names": {p["id"]:p["name"] for p in record.people}})
    if (read_json(request) or {}).get("revision") != record.revision:
        return JsonResponse({"error": "数据已更新，请刷新页面后重新选择版本"}, status=409)
    people = {p["id"] for p in record.people}
    for row in [project, *project["tasks"]]:
        if "ownerIds" in row:
            row["ownerIds"] = [uid for uid in row["ownerIds"] if uid in people]
        if row.get("ownerId") and row["ownerId"] not in people:
            row["ownerId"] = ""
    before = list(projects)
    projects[index] = project
    record.revision += 1
    record.save(update_fields=[kind, "revision"])
    from .history import record_changes
    account, _ = require_account(request)
    scope = "projects" if kind == "projects" else "totals"
    record_changes(account.display_name or account.username, action="还原", source="restore",
                   **{"before_"+scope:before, "after_"+scope:projects})
    return JsonResponse({"revision": record.revision})
