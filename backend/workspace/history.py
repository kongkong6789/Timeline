"""项目历史版本：每次保存把「项目 / 总TIMELINE」的变更记一条，供前端查看与还原。

口径：
- 一次保存（workspace PUT/POST、CLI/MCP 写入、还原）对比前后状态，把有变化的项目各记一条快照；
- 同一个项目连续保存会合并成一条（45 秒内、同一个人、同一动作、非还原），避免拖拽排期刷出一堆；
- 快照只存项目 JSON，附件二进制走 DeliveryAttachment（按 id 仍能找到）；
- 还原不做物理删除：把目标版本写回去，同时再记一条「还原」版本。
"""
from __future__ import annotations

import copy
import json
from datetime import timedelta

from django.utils import timezone

from .models import Workspace, WorkspaceHistory
from .views import valid_payload

MERGE_WINDOW = timedelta(seconds=45)

ENTITY_PROJECT = "project"
ENTITY_TOTAL = "total"


def _dump(value) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)


def _norm(data):
    return json.loads(_dump(data))


def _strip(value):
    """比较前去掉噪声字段。"""
    if isinstance(value, dict):
        return {k: _strip(v) for k, v in value.items() if k != "updatedAt"}
    if isinstance(value, list):
        return [_strip(v) for v in value]
    return value


def _index(items):
    return {item.get("id"): item for item in (items or []) if isinstance(item, dict) and item.get("id")}


def _diff_project(old, new):
    parts = []
    if old is None and new is not None:
        return [f"新建项目「{new.get('name', '')}」"]
    if new is None and old is not None:
        return [f"删除项目「{old.get('name', '')}」"]
    for field, label in (("name", "项目名称"), ("client", "客户"), ("type", "类型"),
                         ("status", "状态"), ("startDate", "启动日期"), ("deadline", "交付日期")):
        if old.get(field) != new.get(field):
            parts.append(f"{label} {old.get(field) or '—'} → {new.get(field) or '—'}")
    if old.get("description") != new.get("description"):
        parts.append("项目说明")
    if [p.get("name") for p in (old.get("phases") or [])] != [p.get("name") for p in (new.get("phases") or [])]:
        parts.append("阶段调整")
    old_tasks, new_tasks = _index(old.get("tasks")), _index(new.get("tasks"))
    added = [new_tasks[i] for i in new_tasks if i not in old_tasks]
    removed = [old_tasks[i] for i in old_tasks if i not in new_tasks]
    changed = [i for i in new_tasks if i in old_tasks and old_tasks[i] != new_tasks[i]]
    if added:
        parts.append(f"新增 {len(added)} 个任务（{'、'.join(t.get('name', '') for t in added[:3])}{'…' if len(added) > 3 else ''}）")
    if removed:
        parts.append(f"删除 {len(removed)} 个任务（{'、'.join(t.get('name', '') for t in removed[:3])}{'…' if len(removed) > 3 else ''}）")
    if changed:
        parts.append(f"修改 {len(changed)} 个任务（{'、'.join(new_tasks[i].get('name', '') for i in changed[:3])}{'…' if len(changed) > 3 else ''}）")
    if not added and not removed and not changed and len(old_tasks) == len(new_tasks) and old.get("tasks") != new.get("tasks"):
        parts.append("任务顺序调整")
    return parts or ["更新"]


def _diff_total(old, new):
    parts = []
    if old is None and new is not None:
        return [f"新建总TIMELINE「{new.get('name', '')}」"]
    if new is None and old is not None:
        return [f"删除总TIMELINE「{old.get('name', '')}」"]
    for field, label in (("name", "项目名称"), ("brand", "品牌"), ("description", "说明"),
                         ("startDate", "开始日期"), ("endDate", "结束日期")):
        if old.get(field) != new.get(field):
            parts.append(f"{label} 调整")
    old_tasks, new_tasks = _index(old.get("tasks")), _index(new.get("tasks"))
    added = [new_tasks[i] for i in new_tasks if i not in old_tasks]
    removed = [old_tasks[i] for i in old_tasks if i not in new_tasks]
    changed = [i for i in new_tasks if i in old_tasks and old_tasks[i] != new_tasks[i]]
    if added:
        parts.append(f"新增 {len(added)} 条事项（{'、'.join(t.get('subcategory', '') for t in added[:3])}{'…' if len(added) > 3 else ''}）")
    if removed:
        parts.append(f"删除 {len(removed)} 条事项（{'、'.join(t.get('subcategory', '') for t in removed[:3])}{'…' if len(removed) > 3 else ''}）")
    if changed:
        labels = [f"{new_tasks[i].get('subcategory', '')}（{new_tasks[i].get('deadline', '') or '无日期'}）" for i in changed[:3]]
        parts.append(f"修改 {len(changed)} 条事项（{'、'.join(labels)}{'…' if len(changed) > 3 else ''}）")
    if (old.get("propagation") or {}) != (new.get("propagation") or {}):
        parts.append("传播规划调整")
    return parts or ["更新"]


def record_changes(actor, *, before_projects=None, after_projects=None,
                   before_totals=None, after_totals=None, action="编辑", source="web", target=None):
    """对比前后状态，给每个有变化的项目/总TIMELINE 记一条历史。返回新增的条目。

    条目存的是**变更前**的快照：这样「还原到这一条」= 回到这次修改之前，
    不会因为条目之间合并而丢掉最初的版本。
    """
    saved = []
    for entity_type, before, after, diff_fn in (
        (ENTITY_PROJECT, before_projects or [], after_projects or [], _diff_project),
        (ENTITY_TOTAL, before_totals or [], after_totals or [], _diff_total),
    ):
        old, new = _index(before), _index(after)
        for entity_id in list(new) + [i for i in old if i not in new]:
            a, b = old.get(entity_id), new.get(entity_id)
            if _strip(a) == _strip(b):
                continue
            summary = "、".join(diff_fn(_strip(a), _strip(b)))
            if b is None:
                action_one = "删除"
            elif a is None:
                action_one = "新增"
            else:
                action_one = action
            name = (b or a or {}).get("name", "")
            saved.append(_record_one(actor, entity_type, entity_id, name, summary,
                                     before=_norm(a) if a is not None else None,
                                     action=action_one, source=source,
                                     restore_from=(target or {}).get("restore_from", "")
                                     if (target or {}).get("entity_id") == entity_id else ""))
    return saved


def _record_one(actor, entity_type, entity_id, name, summary, *, before, action="编辑", source="web",
                restore_from=None):
    """记一条历史。before = 这次修改之前的项目快照（还原的目标）；after 只存标记用。"""
    now = timezone.now()
    actor = actor or ""
    last = WorkspaceHistory.objects.filter(entity_type=entity_type, entity_id=entity_id).order_by("-id").first()
    mergeable = (
        last is not None and not restore_from and source != "restore" and last.source != "restore"
        and source == last.source and last.actor == actor and last.action == action
        and now - last.created_at <= MERGE_WINDOW
    )
    if mergeable:
        # 合并：保留最早的 before（用户要回到的是「这串连续修改之前」），只累加次数、更新摘要
        if last.after is None and before is not None:
            last.after = before
        last.summary = summary
        last.name = name
        last.changes = last.changes + 1
        last.created_at = now
        last.save(update_fields=["after", "summary", "name", "changes", "created_at"])
        return last
    return WorkspaceHistory.objects.create(
        entity_type=entity_type, entity_id=entity_id, name=name, actor=actor,
        action=action, summary=summary, after=before, source=source,
        changes=1, restore_from=restore_from or "",
    )


def capture_state(record, entity_type, entity_id):
    """抓某个项目/总TIMELINE 的当前快照（还原前先抓一份，再写入/还原，最后用 record_changes 对比会丢掉）
    返回 dict 或 None。"""
    items = record.projects if entity_type == ENTITY_PROJECT else record.total_timeline
    for item in (items or []):
        if item.get("id") == entity_id:
            return copy.deepcopy(item)
    return None


def current_snapshot(entry):
    record = Workspace.objects.filter(pk=1).first()
    if record is None:
        return None
    items = record.projects if entry.entity_type == ENTITY_PROJECT else record.total_timeline
    for item in (items or []):
        if item.get("id") == entry.entity_id:
            return copy.deepcopy(item)
    return None


def _valid_snapshot(entity_type, entity_id, snapshot):
    """把快照配上当前 workspace 的其他数据，验证它能否合法写回（用于历史详情/还原）。"""
    if not isinstance(snapshot, dict):
        return False
    record = Workspace.objects.filter(pk=1).first()
    if record is None:
        return False
    projects = copy.deepcopy(record.projects)
    totals = copy.deepcopy(record.total_timeline)
    if entity_type == ENTITY_PROJECT:
        idx = next((i for i, p in enumerate(projects) if p.get("id") == entity_id), None)
        if idx is None:
            projects.append(snapshot)
        else:
            projects[idx] = snapshot
    else:
        idx = next((i for i, t in enumerate(totals) if t.get("id") == entity_id), None)
        if idx is None:
            totals.append(snapshot)
        else:
            totals[idx] = snapshot
    return valid_payload({"revision": record.revision, "projects": projects,
                          "permissions": record.permissions, "totalTimeline": totals,
                          "people": record.people})


def snapshot_of_history(entry):
    """这条历史对应的「还原目标」快照 = 修改前的版本（存于 after 字段）。

    - 编辑/还原：after = 修改前快照（还原回到它）
    - 新增：after 为空 —— 这条就是新建的项目本身（还原目标 = 当前版本）
    - 删除：after = 删除前的快照（还原 = 恢复被删的项目）
    """
    candidate = copy.deepcopy(entry.after) if entry.after is not None else None
    if candidate is not None and not _valid_snapshot(entry.entity_type, entry.entity_id, candidate):
        candidate = None
    if candidate is None:
        candidate = current_snapshot(entry)
    return candidate


def serialize(entry):
    return {
        "id": entry.id,
        "entityType": entry.entity_type,
        "entityId": entry.entity_id,
        "name": entry.name,
        "actor": entry.actor,
        "action": entry.action,
        "summary": entry.summary,
        "changes": entry.changes,
        "createdAt": entry.created_at.isoformat(),
        "source": entry.source,
        "restoreFrom": entry.restore_from,
        "deleted": entry.after is None,
    }


def snapshot_after(entry):
    return copy.deepcopy(entry.after) if entry.after is not None else None
