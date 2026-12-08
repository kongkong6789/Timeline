import json
import re
from datetime import date
from pathlib import Path

from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .models import Workspace

SEED = json.loads(Path(__file__).with_name("seed.json").read_text(encoding="utf-8"))


def valid_date(value):
    try:
        return date.fromisoformat(value).isoformat() == value and 1900 <= int(value[:4]) <= 2200
    except (TypeError, ValueError):
        return False


def strings(values):
    return isinstance(values, list) and all(isinstance(value, str) for value in values)


def valid_project(project):
    if not isinstance(project, dict):
        return False
    if not all(isinstance(project.get(key), str) for key in ("id", "name", "client", "type", "status", "color")):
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
    )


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


def valid_payload(data):
    if not isinstance(data, dict) or type(data.get("revision")) is not int or data["revision"] < 0:
        return False
    projects = data.get("projects")
    return (
        isinstance(projects, list)
        and all(valid_project(project) for project in projects)
        and len({project["id"] for project in projects}) == len(projects)
        and valid_permissions(data.get("permissions"))
    )


@ensure_csrf_cookie
@require_http_methods(["GET", "PUT"])
def workspace(request):
    if request.method == "GET":
        record, _ = Workspace.objects.get_or_create(pk=1, defaults=SEED)
        response = JsonResponse({
            "revision": record.revision, "projects": record.projects, "permissions": record.permissions,
        })
        response["Cache-Control"] = "no-store"
        return response

    try:
        data = json.loads(request.body, parse_constant=reject_constant)
    except (ValueError, RecursionError):
        return JsonResponse({"error": "请求必须包含有效的 JSON。"}, status=400)
    if not valid_payload(data):
        return JsonResponse({"error": "项目、任务或权限数据格式无效。"}, status=400)

    revision = data["revision"]
    updated = Workspace.objects.filter(pk=1, revision=revision).update(
        revision=revision + 1, projects=data["projects"], permissions=data["permissions"],
    )
    if not updated:
        return JsonResponse({"error": "其他页面已保存修改。请刷新后重新提交。"}, status=409)
    return JsonResponse({"revision": revision + 1})


def reject_constant(value):
    raise ValueError(value)
