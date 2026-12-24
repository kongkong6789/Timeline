"""总TIMELINE（独立项目库）的导入逻辑：数据校验、结构构建与写入。

结构必须与前端 frontend/src/total-timeline.js 及 views.valid_total_timeline 对齐。
"""
from datetime import date, timedelta
from typing import Any

from django.db import transaction
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .models import Workspace
from .owners import matching_owner, owner_display
from .schedule_import import is_holiday
from .views import SEED, valid_date, valid_total_timeline

MAX_PROPAGATION_DAYS = 120

# 与前端 totalTimelineCategories 一致：七大业务类别与二级内容
DEFAULT_CATEGORIES: dict[str, list[str]] = {
    "商务部分": ["报价", "合同"],
    "视频": ["TVC", "纪录片", "Social video", "MR延展"],
    "设计": ["KV", "海报", "微信公众号长图文", "MR延展"],
    "策划文案": ["方案", "文案"],
    "周边物料": ["实体周边", "包材"],
    "线下物料": ["大展板", "展台", "Popup"],
    "传播": ["小红书", "抖音", "视频号"],
}

# 与前端 channels 一致：传播规划的类别 / 渠道
DEFAULT_CHANNELS: list[tuple[str, str]] = [
    ("MKT Owned", "微信"),
    ("MKT Owned", "集团抖音\n集团视频号\n集团微博"),
    ("MKT Owned", "集团小红书"),
    ("MKT Owned", "UGC官方互动"),
    ("MKT Owned", "IHG/GM/酒店员工"),
    ("MKT Owned", "Mini Program"),
    ("MKT Owned", "APP"),
    ("合作方", "线上渠道"),
    ("合作方", "星河旅馆上海站"),
    ("Offline Activation", "EVEN酒店"),
    ("PR Amplification", "新闻稿"),
    ("PR Amplification", "Owned Channel"),
    ("PR Amplification", "PR朋友圈"),
    ("PR Amplification", "媒体合作"),
    ("Development MKT Amplification", "微信"),
    ("Development MKT Amplification", "媒体合作"),
    ("Social Amplification", "娱乐营销号"),
    ("Social Amplification", "文化发声、\n生活方式种草、\n圈层共鸣"),
]

TASK_STATUSES = ("待更新", "待确认", "未开始", "进行中", "已完成")


def _loose_date(value: str) -> bool:
    """上线时间 / Deadline 允许带文字后缀（如「2026-12-28 Final」），
    只校验前面可解析的日期部分是否合法。"""
    text = str(value or "").strip()
    if not text:
        return True
    head = text.split()[0].split("（")[0].split("(")[0]
    return valid_date(head)


class TaskInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, description="交付内容名称，例如「TVC」「MV」「Social video」")
    category: str = Field(description=f"业务类别，必须是：{' / '.join(DEFAULT_CATEGORIES)}")
    subcategory: str = Field(default="", description="二级内容。留空时使用 name。")
    publish: str = Field("", description="上线时间，YYYY-MM-DD 或文字")
    deadline: str = Field("", description="制作 Deadline，YYYY-MM-DD 或文字，如「2026-12-28 Final」")
    owner: str = Field("", description="负责人，可留空")
    detail: str = Field("", description="细化时间 / 节点，每行一个节点")
    status: str = Field("待更新", description=f"状态：{' / '.join(TASK_STATUSES)}")

    @model_validator(mode="after")
    def check_fields(self):
        if self.status not in TASK_STATUSES:
            raise ValueError(f"状态必须是：{' / '.join(TASK_STATUSES)}")
        for label, value in (("上线时间", self.publish), ("制作 Deadline", self.deadline)):
            if value and not _loose_date(value):
                raise ValueError(f"{self.name} 的{label}无法识别：{value}")
        if self.category not in DEFAULT_CATEGORIES:
            raise ValueError(f"{self.name} 的类别「{self.category}」不在业务类别里：{' / '.join(DEFAULT_CATEGORIES)}")
        return self

    def resolved_subcategory(self) -> str:
        return (self.subcategory or self.name).strip()


class PhaseInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, description="阶段名，例如「预热」「发布」「长尾」")
    start_date: str = Field(description="阶段开始日 YYYY-MM-DD")
    end_date: str = Field(description="阶段结束日 YYYY-MM-DD")

    @model_validator(mode="after")
    def check(self):
        if not valid_date(self.start_date) or not valid_date(self.end_date):
            raise ValueError("传播阶段日期必须是 YYYY-MM-DD")
        if self.end_date < self.start_date:
            raise ValueError("传播阶段结束日不能早于开始日")
        return self


class TotalTimelineInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_id: str = Field(min_length=1, description="项目稳定 ID（TT- 开头），重复导入同一项目时复用。")
    name: str = Field(min_length=1, description="项目名称")
    brand: str = Field("", description="品牌")
    description: str = Field("", description="项目说明 / 背景")
    start_date: str = Field(description="项目开始日期 YYYY-MM-DD")
    end_date: str = Field(description="项目结束日期 YYYY-MM-DD")
    tasks: list[TaskInput] = Field(default_factory=list, max_length=400)
    phases: list[PhaseInput] = Field(default_factory=list, description="传播阶段，可选")

    @model_validator(mode="after")
    def check_dates(self):
        if not valid_date(self.start_date) or not valid_date(self.end_date):
            raise ValueError("项目起止日期必须是 YYYY-MM-DD")
        if self.end_date < self.start_date:
            raise ValueError("项目结束日不能早于开始日")
        if not self.project_id.strip():
            raise ValueError("project_id 不能为空")
        return self


def _date_labels(start: date, end: date) -> list[str]:
    out = []
    day = start
    while day <= end and len(out) < MAX_PROPAGATION_DAYS:
        out.append(f"{day.month}.{day.day}")
        day += timedelta(days=1)
    return out


def _propagation(start: date, end: date, phases: list[PhaseInput]) -> dict[str, Any]:
    dates = _date_labels(start, end) or _date_labels(start, start)
    last = min(end, start + timedelta(days=MAX_PROPAGATION_DAYS - 1))
    strategy = []
    for phase in sorted(phases, key=lambda p: p.start_date):
        start_offset = (date.fromisoformat(phase.start_date) - start).days
        end_offset = (date.fromisoformat(phase.end_date) - start).days
        start_offset = max(0, min(start_offset, len(dates) - 1))
        end_offset = max(start_offset, min(end_offset, len(dates) - 1))
        strategy.append({"text": phase.text, "startOffset": start_offset, "span": end_offset - start_offset + 1})
    return {
        "startDate": start.isoformat(),
        "endDate": last.isoformat(),
        "dates": dates,
        "strategy": strategy,
        "rows": [
            {
                "category": category,
                "channel": channel,
                "cells": [{"span": 1, "text": ""} for _ in dates],
            }
            for category, channel in DEFAULT_CHANNELS
        ],
    }


def _workspace_people() -> list[dict]:
    """读工作区人员名单，用于把 owner 文本匹配到人员 id。"""
    record = Workspace.objects.filter(pk=1).first()
    return [person for person in ((record.people if record else None) or []) if isinstance(person, dict)]


def build_total_timeline(payload: TotalTimelineInput, people: list[dict] | None = None) -> dict[str, Any]:
    start = date.fromisoformat(payload.start_date)
    end = date.fromisoformat(payload.end_date)
    people = people if people is not None else _workspace_people()
    tasks = []
    for index, item in enumerate(payload.tasks, start=1):
        owner_text = item.owner.strip()
        person = matching_owner(owner_text, people) if owner_text else None
        tasks.append({
            # 确定性 ID：同项目同内容重复提交时结果完全一致，才能做幂等重试
            "id": f"TT-TASK-{payload.project_id.strip()}-{index:03d}",
            "category": item.category,
            "subcategory": item.resolved_subcategory(),
            "publish": item.publish.strip(),
            "deadline": item.deadline.strip(),
            # 负责人能匹配到工作区人员就写 ownerId（前端下拉按 id 找），匹配不到保留原文
            "ownerId": str(person.get("id", "")) if person else "",
            "owner": owner_display(person, owner_text),
            "detail": item.detail.strip(),
            "status": item.status,
        })
    return {
        "id": payload.project_id.strip(),
        "name": payload.name.strip(),
        "brand": payload.brand.strip(),
        "description": payload.description.strip(),
        "startDate": payload.start_date,
        "endDate": payload.end_date,
        "tasks": tasks,
        "propagation": _propagation(start, end, payload.phases),
        "isImported": True,
    }


def summarize(project: dict[str, Any]) -> dict[str, Any]:
    tasks = project["tasks"]
    today = date.today().isoformat()
    overdue = []
    non_workday = []
    for task in tasks:
        deadline = (task.get("deadline") or "").strip()
        day = deadline.split()[0].split("（")[0].split("(")[0] if deadline else ""
        if day and valid_date(day):
            if day < today and task.get("status") != "已完成":
                overdue.append({"name": task["subcategory"], "deadline": deadline})
            # 总TIMELINE 是表格展示，不做日期推算；但周末/节假日的 deadline 提醒一下（排期时不算工作日）
            d = date.fromisoformat(day)
            if is_holiday(d):
                non_workday.append({"name": task["subcategory"], "deadline": deadline})
    return {
        "project_id": project["id"],
        "name": project["name"],
        "task_count": len(tasks),
        "categories": sorted({task["category"] for task in tasks}),
        "start_date": project["startDate"],
        "end_date": project["endDate"],
        "overdue": overdue,
        "non_workday_deadlines": non_workday,
        "plan_days": len(project["propagation"]["dates"]),
    }


def _with_summary(result: dict[str, Any]) -> dict[str, Any]:
    """preview 返回加一层摘要（overdue / non_workday_deadlines），不破坏原 project 字段。"""
    summary = summarize(result["project"])
    return {**summary, "project": result["project"]}


def import_total_timeline(payload: TotalTimelineInput, *, preview: bool = False, replace_existing: bool = False) -> dict[str, Any]:
    project = build_total_timeline(payload)
    if preview:
        return {"project": project, **summarize(project)}
    Workspace.objects.get_or_create(pk=1, defaults=SEED)
    with transaction.atomic():
        record = Workspace.objects.select_for_update().get(pk=1)
        current = list(record.total_timeline or [])
        existing = next((item for item in current if item["id"] == project["id"]), None)
        if existing and existing != project and not replace_existing:
            raise ValueError(f"总TIMELINE 项目 {project['id']} 已存在。更新时使用 replace_existing=true，或换一个 project_id。")
        before_totals = list(record.total_timeline or [])
        if existing != project:
            if existing is None:
                current.append(project)
            else:
                current[current.index(existing)] = project
            if not valid_total_timeline(current):
                raise ValueError("总TIMELINE 数据结构未通过服务端校验，未写入。")
            record.total_timeline = current
            record.revision += 1
            record.save(update_fields=["total_timeline", "revision"])
            try:
                from .history import record_changes
                record_changes("导入", before_totals=before_totals, after_totals=record.total_timeline,
                               action="编辑", source="cli")
            except Exception:  # noqa: BLE001
                pass
    return {**summarize(project), "revision": record.revision, "changed": existing != project}


def list_total_timeline() -> list[dict[str, Any]]:
    record = Workspace.objects.filter(pk=1).first()
    items = (record.total_timeline if record else []) or []
    return [
        {
            "project_id": item["id"], "name": item["name"], "brand": item.get("brand", ""),
            "start_date": item["startDate"], "end_date": item["endDate"],
            "task_count": len(item.get("tasks", [])),
        }
        for item in items
    ]


def _host_ok(url: str) -> tuple[bool, str]:
    """链接仅允许公开 http/https，拒绝本机 / 内网地址。"""
    from urllib.parse import urlparse

    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https"):
        return False, "仅支持 http/https 链接"
    host = (parsed.hostname or "").lower()
    if host in ("localhost", "127.0.0.1", "::1") or host.startswith(("169.254.", "10.", "192.168.")):
        return False, "不支持本机或内网地址"
    return True, ""


def fetch_url(url: str, timeout: float = 12.0) -> dict[str, Any]:
    """读取一个网页链接，返回标题与纯文本片段。受登录墙保护的链接返回提示。"""
    import re
    from html import unescape

    import httpx

    ok, reason = _host_ok(url)
    if not ok:
        return {"url": url, "ok": False, "error": reason}
    try:
        response = httpx.get(url, follow_redirects=True, timeout=timeout,
                             headers={"User-Agent": "Mozilla/5.0 TimelineMCP"})
    except Exception as exc:  # noqa: BLE001
        return {"url": url, "ok": False, "error": f"请求失败：{exc}"}
    final_url = str(response.url)
    if "accounts.feishu.cn" in final_url or "login" in final_url.lower():
        return {"url": url, "ok": False, "final_url": final_url,
                "error": "需要登录，无法匿名读取该链接内容，请把正文粘贴进对话。"}
    html = response.text or ""
    html = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    title_match = re.search(r"<title[^>]*>(.*?)</title>", html, flags=re.S | re.I)
    title = unescape(title_match.group(1)).strip() if title_match else ""
    text = re.sub(r"<[^>]+>", " ", html)
    text = re.sub(r"\s+", " ", unescape(text)).strip()
    return {"url": url, "ok": True, "status": response.status_code, "final_url": final_url,
            "title": title, "excerpt": text[:4000]}
