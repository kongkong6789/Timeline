"""负责人（owner）匹配：把「项目单上的负责人姓名」对到工作区人员 id 上。

工作区里人员存在 Workspace.people（[{id, name, title, titleEnglish, department}]），
总TIMELINE 的 task 用 ownerId + owner 两个字段（owner 是冗余展示名），
项目日历的 task 用 ownerIds 数组。MCP / skill 写入时，用户可能给的是姓名、
「姓名+职位」或只有职位（如「剪辑师」），这里做尽量准的匹配。

匹配顺序（先易后难，每步都退化成「模糊猜」之前先精确）：
  1. 完整姓名完全相等（去空白）
  2. 姓名包含关系 / 去掉职位后缀后的姓名相等
  3. 职位英文/中文命中且该职位只有一个人 → 唯一命中
  4. 都不行 → 返回 None（不猜；调用方保留原始 owner 文本，前端会显示「原记录」）
"""
from __future__ import annotations

import re

# 职位关键词 → 人员 title / department 里会出现的中文或英文片段
_TITLE_HINTS = (
    "制片", "制片助理", "执行制片", "制片总监", "后期制片",
    "剪辑", "剪辑师", "视频剪辑", "剪辑助理",
    "调色", "调色师",
    "平面设计", "设计师", "视觉设计", "aigc", "AIGC", "美术指导", "创意总监",
    "创意策划", "创意", "文案",
    "客户经理", "客户总监", "客户执行", "客户",
    "品牌传播", "品牌",
    "导演", "运营", "商务", "行政", "人事", "出纳", "财务", "司机", "小程序",
)


def _norm(text: str) -> str:
    return re.sub(r"[\s·,，、/|()（）\-—_]+", "", str(text or "")).lower()


def _person_text(person: dict) -> str:
    return " ".join(str(person.get(k, "") or "") for k in ("name", "title", "titleEnglish", "department")).lower()


def _name_only(person: dict) -> str:
    return _norm(person.get("name", ""))


def _strip_title_from_owner(owner: str, name: str) -> str:
    """「张三（制片）」→「张三」；「张三 制片」→「张三」。"""
    text = str(owner or "").strip()
    if not text:
        return ""
    text = re.split(r"[（(]", text)[0].strip()
    return text[: len(name)].strip() if text.startswith(name) else text


def matching_owner(owner: str, people: list[dict]) -> dict | None:
    """把一个负责人文本匹配到人员对象；匹配不到返回 None。"""
    raw = str(owner or "").strip()
    if not raw or not people:
        return None
    text = _norm(raw)
    if not text:
        return None

    # 1) 姓名完全相等
    for person in people:
        if _name_only(person) and _name_only(person) == text:
            return person

    # 2) 姓名包含（「张三（制片）」/「张三 制片」/「制片 张三」）
    for person in people:
        name = _name_only(person)
        if name and len(name) >= 2 and name in text:
            return person

    # 3) 姓名被拆开（「张 三」）——归一化后已覆盖，此处兜底：首尾字相同且长度够
    for person in people:
        name = _name_only(person)
        if len(name) >= 3 and text.startswith(name[:2]) and text.endswith(name[-1]):
            return person

    # 4) 职位关键词命中：只有当该关键词只对应一个人时才认为唯一命中
    lowered = raw.lower()
    hits = []
    for keyword in sorted(set(_TITLE_HINTS), key=len, reverse=True):
        if keyword.lower() in lowered:
            matched = [p for p in people if keyword.lower() in _person_text(p)]
            if len(matched) == 1:
                hits = matched
                break
    if len(hits) == 1:
        return hits[0]
    return None


def find_owner_id(owner: str, people: list[dict]) -> str:
    """返回匹配到的人员 id；匹配不到返回空字符串。"""
    person = matching_owner(owner, people)
    return str(person.get("id", "")) if person else ""


def find_owner_ids(owner: str, people: list[dict]) -> list[str]:
    """一组负责人文本（顿号/逗号/斜杠分隔）→ 人员 id 列表（去重、保序）。"""
    ids: list[str] = []
    for part in re.split(r"[、,，;/|]+", str(owner or "")):
        person = matching_owner(part.strip(), people)
        if person and person.get("id") and person["id"] not in ids:
            ids.append(str(person["id"]))
    return ids


def owner_display(person: dict | None, fallback: str = "") -> str:
    return str((person or {}).get("name", "") or fallback or "").strip()
