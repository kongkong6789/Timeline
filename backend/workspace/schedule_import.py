from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from graphlib import CycleError, TopologicalSorter
from typing import Annotated, Literal

from django.db import transaction
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from .models import Workspace
from .views import SEED, valid_date

Key = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
DEFAULT_PHASE_KEYS = {"kickoff", "concept", "develop", "prep", "production", "post", "review", "deliver"}
PHASE_COLORS = ("#0F766E", "#3159CF", "#B7791F", "#7C3AED", "#C2410C", "#168B9A", "#BE185D", "#4D7C0F")
Role = Literal["producer", "creative", "script", "design", "motion", "editor", "qa", "client"]


class PhaseInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: Key
    name: Title


class TaskInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: Key
    name: Title
    phase: Key = Field("develop", description="阶段 key。提供自定义阶段时，使用该项目 phases 中的 key。")
    milestone: bool | None = Field(None, description="交付、签批等应重点标注的关键节点。")
    role: Role = "producer"
    earliest_start: date | None = Field(None, description="文件给出的最早日期。没有明确日期时留空。")
    duration: int = Field(1, ge=1, le=500, description="预计工作日，至少 1 天。")
    headcount: int = Field(1, ge=1, le=100)
    intensity: float = Field(1, ge=0.1, le=1)
    depends_on: list[Key] = Field(default_factory=list, description="前置任务的 key。")
    deliverables: list[Title] = Field(default_factory=list, max_length=30)
    note: str = Field("", max_length=2000, description="原文约束、待确认项及排期假设。")
    source: str = Field("", max_length=300, description="依据，例如文件名和页码、工作表或章节。")


class ScheduleInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_key: Key = Field(description="项目的稳定代号。重复导入同一项目时复用该代号。")
    name: Title
    start_date: date
    deadline: date
    client: str = Field("", max_length=200)
    project_type: Title = "其他项目"
    holidays: list[date] = Field(default_factory=list, max_length=366)
    source_files: list[Title] = Field(default_factory=list, max_length=30)
    phases: list[PhaseInput] = Field(
        default_factory=list, max_length=24,
        description="由本次 Brief 推导并按制作顺序排列的项目专属阶段；每项含 key 和 name。",
    )
    tasks: list[TaskInput] = Field(min_length=1, max_length=250)

    @model_validator(mode="after")
    def check_dates(self):
        dates = [self.start_date, self.deadline, *self.holidays]
        dates.extend(task.earliest_start for task in self.tasks if task.earliest_start)
        if not all(valid_date(day.isoformat()) for day in dates):
            raise ValueError("日期必须在 1900 至 2200 年之间。")
        if self.deadline < self.start_date:
            raise ValueError("目标交付日不能早于项目启动日。")
        keys = {phase.key for phase in self.phases}
        if len(keys) != len(self.phases):
            raise ValueError("项目阶段 key 必须唯一。")
        unknown = {task.phase for task in self.tasks} - (keys or DEFAULT_PHASE_KEYS)
        if unknown:
            raise ValueError("任务引用了未定义阶段：" + "、".join(sorted(unknown)))
        return self


def next_workday(day, holidays):
    while day.weekday() >= 5 or day in holidays:
        day += timedelta(days=1)
    return day


def build_project(schedule):
    by_key = {task.key: task for task in schedule.tasks}
    if len(by_key) != len(schedule.tasks):
        raise ValueError("任务 key 重复。请为每项任务使用唯一 key。")
    for task in schedule.tasks:
        missing = set(task.depends_on) - by_key.keys()
        if missing:
            raise ValueError(f"任务 {task.key} 引用了不存在的前置：{', '.join(sorted(missing))}")
    graph = TopologicalSorter({task.key: task.depends_on for task in schedule.tasks})
    try:
        order = list(graph.static_order())
    except CycleError as error:
        raise ValueError("检测到循环依赖：" + " → ".join(error.args[1])) from error

    holidays = set(schedule.holidays)
    results = {}
    for key in order:
        task = by_key[key]
        start = max(schedule.start_date, task.earliest_start or schedule.start_date)
        for dep in task.depends_on:
            start = max(start, date.fromisoformat(results[dep]["end"]) + timedelta(days=1))
        start = end = next_workday(start, holidays)
        for _ in range(task.duration - 1):
            end = next_workday(end + timedelta(days=1), holidays)
        if end.year > 2200:
            raise ValueError(f"任务 {task.key} 超出了支持的排期日期范围。")
        days = Decimal(task.duration * task.headcount) * Decimal(str(task.intensity))
        note = "\n".join(part for part in (task.note, f"来源：{task.source}" if task.source else "") if part)
        results[key] = {
            "id": key, "name": task.name, "phase": task.phase, "role": task.role,
            "manualStart": task.earliest_start.isoformat() if task.earliest_start else None,
            "duration": task.duration, "headcount": task.headcount, "intensity": task.intensity,
            "deps": task.depends_on, "deliverables": task.deliverables, "note": note,
            "start": start.isoformat(), "end": end.isoformat(),
            **({"milestone": task.milestone} if task.milestone is not None else {}),
            "personDays": 0 if task.role == "client" else float(days.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)),
        }
    return {
        "id": f"MCP-{schedule.project_key.lower()}", "name": schedule.name, "client": schedule.client,
        "type": schedule.project_type, "status": "待启动", "color": "#0f766e",
        "startDate": schedule.start_date.isoformat(), "deadline": schedule.deadline.isoformat(),
        "holidays": [day.isoformat() for day in sorted(holidays)], "source": "AI MCP",
        "sourceFiles": schedule.source_files, "tasks": list(results.values()),
        **({"phases": [
            {"id": phase.key, "name": phase.name, "color": PHASE_COLORS[index % len(PHASE_COLORS)]}
            for index, phase in enumerate(schedule.phases)
        ]} if schedule.phases else {}),
    }


def import_schedule(payload, *, preview=False, replace_existing=False):
    project = build_project(ScheduleInput.model_validate(payload))
    tasks = project["tasks"]
    end = max(task["end"] for task in tasks)
    result = {
        "project_id": project["id"], "name": project["name"], "task_count": len(tasks),
        "planned_end": end, "deadline": project["deadline"], "overdue": end > project["deadline"],
    }
    if preview:
        return {**result, "tasks": tasks, "phases": project.get("phases", [])}
    Workspace.objects.get_or_create(pk=1, defaults=SEED)
    with transaction.atomic():
        record = Workspace.objects.select_for_update().get(pk=1)
        existing = next((item for item in record.projects if item["id"] == project["id"]), None)
        if existing:
            assignments = {task["id"]: task["ownerIds"] for task in existing["tasks"] if "ownerIds" in task}
            for task in project["tasks"]:
                if task["id"] in assignments:
                    task["ownerIds"] = assignments[task["id"]]
            for key in ("confirmed", "ownerIds"):
                if key in existing:
                    project[key] = existing[key]
        if existing and existing != project and not replace_existing:
            raise ValueError(f"项目 {project['id']} 已存在。更新时使用 replace_existing=true，或提供新 project_key。")
        if existing != project:
            if existing is None:
                record.projects.append(project)
            else:
                record.projects[record.projects.index(existing)] = project
            record.revision += 1
            record.save(update_fields=["projects", "revision"])
    return {**result, "revision": record.revision, "changed": existing != project}
