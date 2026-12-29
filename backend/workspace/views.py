import json
import re
from uuid import UUID
from datetime import date
from pathlib import Path

from django.db import transaction
from django.http import FileResponse, JsonResponse
from django.shortcuts import get_object_or_404
from io import BytesIO
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from . import access
from .auth import read_json, current_account, require_account
from .models import DeliveryAttachment, Workspace

SEED = json.loads(Path(__file__).with_name("seed.json").read_text(encoding="utf-8"))


def valid_date(value):
    try:
        return date.fromisoformat(value).isoformat() == value and 1900 <= int(value[:4]) <= 2200
    except (TypeError, ValueError):
        return False


def strings(values):
    return isinstance(values, list) and all(isinstance(value, str) for value in values)


def valid_owners(item):
    owners = item.get("ownerIds", [])
    return strings(owners) and len(set(owners)) == len(owners)


def valid_project(project):
    if not isinstance(project, dict):
        return False
    if not all(isinstance(project.get(key), str) for key in ("id", "name", "client", "type", "status", "color")):
        return False
    if not valid_owners(project):
        return False
    if not isinstance(project.get("confirmed", False), bool):
        return False
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", project["color"]):
        return False
    if not all(valid_date(project.get(key)) for key in ("startDate", "deadline")):
        return False
    phases = project.get("phases")
    if phases is not None:
        if not isinstance(phases, list) or not phases or len(phases) > 24:
            return False
        for phase in phases:
            if not isinstance(phase, dict):
                return False
            if not all(isinstance(phase.get(key), str) for key in ("id", "name", "color")):
                return False
            if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}", phase["id"]):
                return False
            if not phase["name"].strip() or not re.fullmatch(r"#[0-9a-fA-F]{6}", phase["color"]):
                return False
        if len({phase["id"] for phase in phases}) != len(phases):
            return False
    holidays = project.get("holidays")
    tasks = project.get("tasks")
    if not isinstance(holidays, list) or not all(valid_date(day) for day in holidays):
        return False
    if not isinstance(tasks, list) or not all(valid_task(task) for task in tasks):
        return False
    if phases and {task["phase"] for task in tasks} - {phase["id"] for phase in phases}:
        return False
    return len({task["id"] for task in tasks}) == len(tasks)


def valid_task(task):
    return (
        isinstance(task, dict)
        and all(isinstance(task.get(key), str) for key in ("id", "name", "phase", "role"))
        and isinstance(task.get("allowNonWorkdayStart", False), bool)
        and (task.get("manualStart") is None or valid_date(task["manualStart"]))
        and all(type(task.get(key)) in (int, float) and 1 <= task[key] <= 10000 for key in ("duration", "headcount"))
        and type(task.get("intensity")) in (int, float)
        and 0.1 <= task["intensity"] <= 1
        and strings(task.get("deps"))
        and strings(task.get("deliverables"))
        and task.get("status", "未开始") in ("待更新", "待确认", "未开始", "进行中", "已完成", "done")
        and valid_owners(task)
        and valid_delivery_attachments(task)
    )


def valid_delivery_attachments(task):
    entries = task.get("deliveryAttachments", [])
    if not isinstance(entries, list):
        return False
    for entry in entries:
        if not isinstance(entry, dict) or entry.get("item") not in task["deliverables"]:
            return False
        name = entry.get("name")
        key = entry.get("id")
        if (not isinstance(name, str) or not 0 < len(name) <= 255
                or any(ord(char) < 32 for char in name) or not isinstance(key, str)):
            return False
        try:
            if str(UUID(key)) != key:
                return False
        except ValueError:
            return False
    return len({entry["item"] for entry in entries}) == len(entries)


def valid_permissions(permissions):
    if not isinstance(permissions, dict):
        return False
    roles, users = permissions.get("roles"), permissions.get("users")
    if not isinstance(roles, list) or not isinstance(users, list):
        return False
    for role in roles:
        if not isinstance(role, dict) or not isinstance(role.get("permissions"), dict):
            return False
        if not all(isinstance(role.get(key), str) for key in ("id", "name", "description")):
            return False
        if not all(strings(actions) for actions in role["permissions"].values()):
            return False
    return all(
        isinstance(user, dict)
        and all(isinstance(user.get(key), str) for key in ("id", "name", "department", "roleId", "status"))
        for user in users
    )


def valid_total_timeline(items):
    if not isinstance(items, list) or len(items) > 200:
        return False
    for item in items:
        if not isinstance(item, dict) or not all(isinstance(item.get(key), str) for key in ("id", "name", "brand", "description")):
            return False
        if not all(valid_date(item.get(key)) for key in ("startDate", "endDate")):
            return False
        categories = item.get("businessCategories", [])
        if not strings(categories) or any(not name.strip() or name == "all" for name in categories):
            return False
        tasks, plan = item.get("tasks"), item.get("propagation")
        if not isinstance(tasks, list) or not isinstance(plan, dict):
            return False
        if "startDate" in plan and not valid_date(plan["startDate"]):
            return False
        if not all(isinstance(task, dict) and all(isinstance(task.get(key), str) for key in
                   ("id", "category", "subcategory", "publish", "deadline", "owner", "detail", "status")) for task in tasks):
            return False
        if "displayRange" in plan:
            bounds = plan["displayRange"]
            if not isinstance(bounds, dict) or not all(valid_date(bounds.get(k)) for k in ("start", "end")):
                return False
            if not 0 <= (date.fromisoformat(bounds["end"]) - date.fromisoformat(bounds["start"])).days < 366:
                return False
        dates, strategy, rows = (plan.get(key) for key in ("dates", "strategy", "rows"))
        if not strings(dates) or not 1 <= len(dates) <= 366 or not isinstance(strategy, list) or not isinstance(rows, list):
            return False
        for phase in strategy:
            if not isinstance(phase, dict) or not isinstance(phase.get("text"), str):
                return False
            offset, span = phase.get("startOffset"), phase.get("span")
            if type(offset) is not int or type(span) is not int or offset < 0 or span < 1 or offset + span > len(dates):
                return False
        for row in rows:
            if not isinstance(row, dict) or not all(isinstance(row.get(key), str) for key in ("category", "channel")):
                return False
            cells = row.get("cells")
            if not isinstance(cells, list) or not all(isinstance(cell, dict) and
                isinstance(cell.get("text"), str) and type(cell.get("span")) is int and cell["span"] > 0 for cell in cells):
                return False
            if sum(cell["span"] for cell in cells) != len(dates):
                return False
    return len({item["id"] for item in items}) == len(items)


def valid_people(people):
    if not isinstance(people, list) or len(people) > 3000:
        return False
    bound = set()
    for person in people:
        if not isinstance(person, dict):
            return False
        for key, length in (("id", 64), ("name", 80), ("title", 200), ("department", 100)):
            value = person.get(key)
            if not isinstance(value, str) or len(value) > length:
                return False
        uid = person.get("wecomId", "")
        if not isinstance(uid, str) or not re.fullmatch(r"[a-zA-Z0-9_.@-]{0,64}", uid):
            return False
        if uid:
            if uid.lower() == "@all" or uid.lower() in bound:
                return False
            bound.add(uid.lower())
        title_english = person.get("titleEnglish", "")
        if not isinstance(title_english, str) or len(title_english) > 160:
            return False
        if not all(person[key].strip() for key in ("id", "name", "title")):
            return False
    return len({person["id"] for person in people}) == len(people)


def valid_payload(data):
    if not isinstance(data, dict) or type(data.get("revision")) is not int or data["revision"] < 0:
        return False
    projects = data.get("projects")
    return (
        isinstance(projects, list)
        and all(valid_project(project) for project in projects)
        and len({project["id"] for project in projects}) == len(projects)
        and valid_permissions(data.get("permissions"))
        and ("totalTimeline" not in data or valid_total_timeline(data["totalTimeline"]))
        and ("people" not in data or valid_people(data["people"]))
        and ("people" not in data or
             {owner for project in projects for item in [project, *project["tasks"]]
              for owner in item.get("ownerIds", [])}
             <= {person["id"] for person in data["people"]})
    )


@ensure_csrf_cookie
@require_http_methods(["GET", "PUT", "POST"])
def workspace(request):
    account, error = require_account(request)
    if error:
        return error
    if request.method == "GET":
        record, _ = Workspace.objects.get_or_create(pk=1, defaults=SEED)
        scope = access.scoped(record, account)
        response = JsonResponse({
            "revision": record.revision, "projects": scope["projects"], "permissions": scope["permissions"],
            "totalTimeline": scope["total_timeline"],
            "people": access.people_for(record, account),
        })
        response["Cache-Control"] = "no-store"
        return response

    try:
        raw = request.POST.get("snapshot", "") if request.method == "POST" else request.body
        data = json.loads(raw, parse_constant=reject_constant)
    except (ValueError, RecursionError):
        return JsonResponse({"error": "请求必须包含有效的 JSON。"}, status=400)
    if not valid_payload(data):
        return JsonResponse({"error": "项目、任务或权限数据格式无效。"}, status=400)

    revision = data["revision"]
    attachments = [entry for project in data["projects"] for task in project["tasks"]
                   for entry in task.get("deliveryAttachments", [])]
    references = {entry["id"]: entry["name"] for entry in attachments}
    files = request.FILES
    if sum(file.size for file in files.values()) > 50 * 1024 * 1024 or any(
           key not in references or not 0 < file.size <= 25 * 1024 * 1024
           or len(files.getlist(key)) != 1 for key, file in files.items()):
        return JsonResponse({"error": "附件必须对应交付物，单个文件最多 25 MB，每次合计最多 50 MB。"}, status=400)
    with transaction.atomic():
        record = Workspace.objects.select_for_update().filter(pk=1, revision=revision).first()
        if not record:
            return JsonResponse({"error": "其他页面已保存修改。请刷新后重新提交。"}, status=409)
        try:
            access.merge(record, account, data, files)
        except PermissionError:
            return access.denied()
        if not valid_payload(data):
            return JsonResponse({"error": "合并后的项目数据无效。"}, status=400)
        extra = {"total_timeline": data["totalTimeline"], "people": data.get("people", record.people)}
        references = {a["id"]: a["name"] for p in data["projects"] for t in p["tasks"]
                      for a in t.get("deliveryAttachments", [])}
        existing = {str(key) for key in DeliveryAttachment.objects.filter(pk__in=references).values_list("pk", flat=True)}
        if existing | set(files) != set(references) or existing & set(files):
            transaction.set_rollback(True)
            return JsonResponse({"error": "附件已更新或不存在，请重新选择文件。"}, status=400)
        for key, file in files.items():
            DeliveryAttachment.objects.create(id=key, name=references[key], content=file.read())
        before = {"projects": record.projects, "total_timeline": record.total_timeline}
        record.projects = data["projects"]
        record.permissions = data["permissions"]
        for field, value in extra.items():
            setattr(record, field, value)
        record.revision += 1
        record.save()
        record_history(request, before, data)
        DeliveryAttachment.objects.filter(versions__isnull=True).exclude(pk__in=references).delete()
    return JsonResponse({"revision": revision + 1})


def record_history(request, before, data):
    """把本次保存涉及的项目/总TIMELINE 各记一条历史（同一事务内，失败不影响保存）。"""
    try:
        from .history import record_changes
        account = current_account(request)
        actor = (account.display_name or account.username or "") if account else ""
        record_changes(
            actor,
            before_projects=before.get("projects") or [],
            after_projects=data.get("projects") or [],
            before_totals=before.get("total_timeline") or [],
            after_totals=data.get("totalTimeline", before.get("total_timeline") or []),
            action="编辑", source="web",
        )
    except Exception:  # noqa: BLE001 —— 历史记录失败不能影响正常保存
        pass


@require_http_methods(["GET"])
def delivery_attachment(request, attachment_id):
    account, error = require_account(request)
    if error:
        return error
    if account.role != "admin":
        record = Workspace.objects.get(pk=1)
        keys = [p["id"] for p in record.projects
                if access.allowed(record, account, "tasks", "view", "projects:" + p["id"])]
        current = any(a["id"] == str(attachment_id) for p in record.projects if p["id"] in keys
                      for t in p["tasks"] for a in t.get("deliveryAttachments", []))
        if not current and not DeliveryAttachment.objects.filter(
                pk=attachment_id, versions__kind="projects", versions__project_key__in=keys).exists():
            return access.denied()
    attachment = get_object_or_404(DeliveryAttachment, pk=attachment_id)
    response = FileResponse(BytesIO(attachment.content), as_attachment=True,
                            filename=attachment.name, content_type="application/octet-stream")
    response["X-Content-Type-Options"] = "nosniff"
    return response


@require_http_methods(["POST"])
def authorize_export(request):
    account, error = require_account(request)
    if error:
        return error
    data = read_json(request) or {}
    module, ids = data.get("module"), data.get("ids")
    if module not in access.MODULES or not strings(ids) or not ids:
        return access.denied()
    record = Workspace.objects.get(pk=1)
    kind = "total_timeline" if module == "production" else "projects"
    keys = {p["id"] for p in getattr(record, kind)}
    if not set(ids) <= keys or not all(access.allowed(record, account, module, "export", kind + ":" + pid)
                                       for pid in ids):
        return access.denied()
    return JsonResponse({"ok": True})


def reject_constant(value):
    raise ValueError(value)
