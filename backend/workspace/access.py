"""Project ACLs live outside versioned project snapshots. Only the server merges scopes."""
from django.http import JsonResponse
from .models import Account, TimelineVersion, WorkspaceHistory

ACTIONS = ["view", "create", "edit", "delete", "export", "manage"]
MODULES = ("projects", "tasks", "production")
ROLES = ("admin", "project_manager", "member", "viewer")
KINDS = {"projects": "projects", "total_timeline": "production"}


def denied():
    return JsonResponse({"error": "无此操作权限，请刷新页面或联系管理员。"}, status=403)


def defaults():
    result = []
    names = ["系统管理员", "项目负责人", "项目成员", "只读访客"]
    descriptions = ["自动拥有所有项目的全部权限", "维护排期、交付与项目成员", "参与授权项目的任务协作", "查看授权项目"]
    for role, name, desc in zip(ROLES, names, descriptions):
        matrix = {}
        for mod in MODULES:
            if role == "admin":
                actions = ACTIONS
            elif role == "project_manager":
                actions = [a for a in ACTIONS if a != "delete" or mod != "projects"]
            elif role == "member" and mod != "projects":
                actions = ["view", "edit"]
            else:
                actions = ["view"]
            matrix[mod] = list(actions)
        result.append(dict(id=role, name=name, description=desc, permissions=matrix))
    return result


def roles_for(record):
    if record.permissions.get("aclVersion") == 1:
        return record.permissions["roles"]
    return defaults()


def allowed(record, account, module, action, key=None):
    if account.role == "admin":
        return True
    role = account.role
    if key is not None:
        value = record.permissions.get("members", {}).get(key, {}).get(str(account.pk))
        if value not in (*ROLES[1:], "inherit"):
            return False
        if value != "inherit":
            role = value
    if role not in ROLES[1:]:
        return False
    actions = next(r for r in roles_for(record) if r["id"] == role)["permissions"][module]
    return "view" in actions and action in actions


def visible(record, account, kind, pid):
    key = kind + ":" + pid
    return allowed(record, account, KINDS[kind], "view", key) or (
        kind == "projects" and allowed(record, account, "tasks", "view", key))


def history_allowed(record, account, kind, pid, restore=False):
    if account.role == "admin":
        return True
    key = kind + ":" + pid
    module = "tasks" if kind == "projects" else "production"
    return (any(p["id"] == pid for p in getattr(record, kind))
            and allowed(record, account, module, "manage" if restore else "view", key)
            and (not restore or allowed(record, account, KINDS[kind], "edit", key)))


def people_for(record, account):
    if account.role == "admin":
        return record.people
    fields = ("id", "name", "department", "title", "titleEnglish")
    return [{k: p[k] for k in fields if k in p} for p in record.people]


def scoped(record, account):
    result = {}
    members = {}
    directory = account.role == "admin" or any(
        allowed(record, account, mod, "create") and allowed(record, account, mod, "manage")
        for mod in KINDS.values())
    for kind, module in KINDS.items():
        rows = []
        for p in getattr(record, kind):
            if not visible(record, account, kind, p["id"]):
                continue
            key = kind + ":" + p["id"]
            grants = record.permissions.get("members", {}).get(key, {})
            if allowed(record, account, module, "manage", key):
                directory = True
                members[key] = grants
            else:
                members[key] = {str(account.pk): grants[str(account.pk)]}
            if kind == "projects" and not allowed(record, account, "tasks", "view", key):
                p = {**p, "tasks": []}
            rows.append(p)
        result[kind] = rows
    users = []
    if directory:
        people = {p["id"]: p for p in record.people}
        for user in Account.objects.all():
            person = people.get(user.person_id, {})
            users.append(dict(id=str(user.pk), name=person.get("name") or user.display_name or user.username,
                              username=user.username, department=person.get("department") or "",
                              status="启用" if user.active else "停用", roleId=user.role))
    result["permissions"] = dict(aclVersion=1, roles=roles_for(record), users=users, members=members)
    return result


def require(condition):
    if not condition:
        raise PermissionError


def check_changes(old, new, module, can):
    before = {t["id"]: t for t in old["tasks"]}
    after = {t["id"]: t for t in new["tasks"]}
    require(len(after) == len(new["tasks"]))
    if before.keys() - after.keys():
        require(can(module, "delete"))
    if after.keys() - before.keys():
        require(can(module, "create"))
    if (any(before[k] != after[k] for k in before.keys() & after.keys())
            or [k for k in before if k in after] != [k for k in after if k in before]):
        require(can(module, "edit"))
    if {**old, "tasks": []} != {**new, "tasks": []}:
        require(can("projects" if module == "tasks" else module, "edit"))


def merge(record, account, data, files):
    """Validate against locked, original grants. Never trust a submitted role or user list."""
    source = scoped(record, account)
    admin = account.role == "admin"
    config = data["permissions"]
    roles = roles_for(record)
    if config["roles"] != roles:
        require(admin and config.get("aclVersion") == 1)
        roles = defaults()
        require([r["id"] for r in config["roles"]] == list(ROLES))
        for role, sent in zip(roles[1:], config["roles"][1:]):
            for mod in MODULES:
                actions = sent["permissions"].get(mod, [])
                require(set(actions) <= set(ACTIONS))
                role["permissions"][mod] = actions
    if not admin:
        if "people" in data:
            require(data["people"] == people_for(record, account))
        data["people"] = record.people
    grants = dict(record.permissions.get("members", {}))
    submitted = config.get("members", {})
    require(isinstance(submitted, dict))
    uid = str(account.pk)
    if not admin:
        keys = {kind + ":" + p["id"] for kind in KINDS for p in source[kind]}
        keys.update("projects:" + p["id"] for p in data["projects"])
        keys.update("total_timeline:" + p["id"] for p in data.get("totalTimeline", []))
        require(submitted.keys() <= keys)
    for kind, module in KINDS.items():
        field = "projects" if kind == "projects" else "totalTimeline"
        current = {p["id"]: p for p in getattr(record, kind)}
        visible_rows = {p["id"]: p for p in source[kind]}
        incoming = data.get(field, source[kind])
        updates = {p["id"]: p for p in incoming}
        require(len(updates) == len(incoming))
        for pid in visible_rows.keys() - updates.keys():
            key = kind + ":" + pid
            require(allowed(record, account, module, "delete", key))
            grants.pop(key, None)
        for pid, row in updates.items():
            require(pid and pid != "all")
            key = kind + ":" + pid
            def can(mod, action):
                return allowed(record, account, mod, action, key)
            if pid not in current:
                require(allowed(record, account, module, "create"))
                if not admin:
                    require(not TimelineVersion.objects.filter(kind=kind, project_key=pid).exists())
                    require(not WorkspaceHistory.objects.filter(
                        entity_type="project" if kind == "projects" else "total", entity_id=pid).exists())
                    require(not row["tasks"] or allowed(record, account, "tasks" if kind == "projects" else module, "create"))
                grants[key] = {} if admin else {uid: "inherit"}
            else:
                require(pid in visible_rows)
                old = visible_rows[pid]
                if not admin and row != old:
                    check_changes(old, row, "tasks" if kind == "projects" else module, can)
                if kind == "projects" and not can("tasks", "view"):
                    row["tasks"] = current[pid]["tasks"]
                previous = source["permissions"]["members"][key]
                changed = submitted.get(key, previous)
                if changed != previous:
                    require(can(module, "manage") and isinstance(changed, dict))
                    require(admin or changed.get(uid) == previous.get(uid))
                    choices = {str(pk) for pk in Account.objects.exclude(role="admin").values_list("pk", flat=True)}
                    require(all(k in choices and v in (*ROLES[1:], "inherit") for k, v in changed.items()))
                    grants[key] = changed
            if kind == "projects" and not admin:
                def ids(p):
                    return {a["id"] for t in p["tasks"] for a in t.get("deliveryAttachments", [])}
                require(ids(row) <= ids(current.get(pid, {"tasks": []})) | set(files))
        data[field] = [updates.get(k, p) for k, p in current.items() if k not in visible_rows or k in updates]
        data[field].extend(p for k, p in updates.items() if k not in current)
    data["permissions"] = dict(aclVersion=1, roles=roles, users=[], members=grants)
