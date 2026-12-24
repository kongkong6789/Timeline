from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from graphlib import CycleError, TopologicalSorter
from typing import Annotated, Literal

from django.db import transaction
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from .deliverables import suggested_deliverables
from .models import Workspace
from .owners import find_owner_ids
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
    duration: int = Field(1, ge=1, le=500, description="预计工作日，至少 1 天；周六日/元旦/法定节假日/项目 holidays 自动跳过，不计入天数。")
    headcount: int = Field(1, ge=1, le=100)
    intensity: float = Field(1, ge=0.1, le=1)
    depends_on: list[Key] = Field(default_factory=list, description="前置任务的 key。")
    deliverables: list[Title] = Field(default_factory=list, max_length=30)
    note: str = Field("", max_length=2000, description="原文约束、待确认项及排期假设。")
    source: str = Field("", max_length=300, description="依据，例如文件名和页码、工作表或章节。")
    owner: str = Field("", max_length=200, description="负责人姓名（可多人，顿号/逗号分隔）；会按工作区人员名单匹配成 ownerIds，匹配不到保留空")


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


# 内置节假日：元旦 1/1 固定；春节 / 清明 / 劳动节 / 端午 / 中秋 / 国庆按年份表
# （农历节日逐年不同，未列出的年份只按周日+项目 holidays 计算，可在 holidays 里手补）。
BUILTIN_HOLIDAYS = {"01-01"}
DATED_HOLIDAYS = {
    # 2026
    "2026-02-17", "2026-02-18", "2026-02-19", "2026-02-20", "2026-02-23",
    "2026-04-06", "2026-05-01", "2026-06-19", "2026-09-25",
    "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05", "2026-10-06", "2026-10-07",
    # 2027
    "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11",
    "2027-04-05", "2027-05-01", "2027-06-09", "2027-09-15",
    "2027-10-01", "2027-10-02", "2027-10-03", "2027-10-04", "2027-10-05", "2027-10-06", "2027-10-07",
    # 2028
    "2028-01-26", "2028-01-27", "2028-01-28", "2028-01-29", "2028-02-02",
    "2028-04-04", "2028-05-01", "2028-05-28", "2028-10-03",
    "2028-10-01", "2028-10-02", "2028-10-03", "2028-10-04", "2028-10-05", "2028-10-06", "2028-10-07",
}


def _builtin_days(first_year, last_year):
    """落在 [first_year, last_year] 区间的年份型节假日（date 对象）。"""
    out = []
    for iso in sorted(DATED_HOLIDAYS):
        d = date.fromisoformat(iso)
        if first_year <= d.year <= last_year:
            out.append(d)
    return out


def is_builtin_holiday(day):
    return day.strftime("%m-%d") in BUILTIN_HOLIDAYS or day.isoformat() in DATED_HOLIDAYS


def is_holiday(day, holidays=()):
    """周末 / 元旦 / 法定节假日 / 项目自定义 holidays 都算非工作日，不计入工期天数。"""
    return day.weekday() >= 5 or day in holidays or is_builtin_holiday(day)


def next_workday(day, holidays):
    while day.weekday() >= 5 or day in holidays or is_builtin_holiday(day):
        day += timedelta(days=1)
    return day


def add_workdays(start, count, holidays):
    """从 start 起按工作日推进 count 天（start 本身算第 1 天，必须已是工作日）。"""
    day = start
    for _ in range(max(0, count)):
        day = next_workday(day + timedelta(days=1), holidays)
    return day


def _workspace_people() -> list[dict]:
    record = Workspace.objects.filter(pk=1).first()
    return [person for person in ((record.people if record else None) or []) if isinstance(person, dict)]


def build_project(schedule, people: list[dict] | None = None):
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
    people = people if people is not None else _workspace_people()
    results = {}
    for key in order:
        task = by_key[key]
        start = max(schedule.start_date, task.earliest_start or schedule.start_date)
        for dep in task.depends_on:
            start = max(start, date.fromisoformat(results[dep]["end"]) + timedelta(days=1))
        # start / end 都落在工作日上；工期按工作日算，周末 + 节假日 + 元旦都跳过
        start = next_workday(start, holidays)
        end = add_workdays(start, task.duration - 1, holidays)
        if end.year > 2200:
            raise ValueError(f"任务 {task.key} 超出了支持的排期日期范围。")
        days = Decimal(task.duration * task.headcount) * Decimal(str(task.intensity))
        note = "\n".join(part for part in (task.note, f"来源：{task.source}" if task.source else "") if part)
        owner_ids = find_owner_ids(task.owner, people) if task.owner else []
        results[key] = {
            "id": key, "name": task.name, "phase": task.phase, "role": task.role,
            "manualStart": task.earliest_start.isoformat() if task.earliest_start else None,
            "duration": task.duration, "headcount": task.headcount, "intensity": task.intensity,
            "deps": task.depends_on, "deliverables": task.deliverables or suggested_deliverables(task.name), "note": note,
            "start": start.isoformat(), "end": end.isoformat(),
            **({"milestone": task.milestone} if task.milestone is not None else {}),
            **({"ownerIds": owner_ids} if owner_ids else {}),
            **({"owner": task.owner.strip()} if task.owner.strip() else {}),
            "personDays": 0 if task.role == "client" else float(days.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)),
        }
    return {
        "id": f"MCP-{schedule.project_key.lower()}", "name": schedule.name, "client": schedule.client,
        "type": schedule.project_type, "status": "待启动", "color": "#0f766e",
        "startDate": schedule.start_date.isoformat(), "deadline": schedule.deadline.isoformat(),
        # 把内置法定节假日（年份型，含 01-01）也写进项目 holidays，前端 isHoliday 用同一份口径
        "holidays": sorted({d.isoformat() for d in (
            holidays | set(_builtin_days(schedule.start_date.year, schedule.deadline.year))
            | {date(y, 1, 1) for y in range(schedule.start_date.year, schedule.deadline.year + 1)}
        )}), "source": "AI MCP",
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
        before_projects = list(record.projects or [])
        if existing != project:
            if existing is None:
                record.projects.append(project)
            else:
                record.projects[record.projects.index(existing)] = project
            record.revision += 1
            record.save(update_fields=["projects", "revision"])
            try:
                from .history import record_changes
                record_changes("导入", before_projects=before_projects, after_projects=record.projects,
                               action="编辑", source="cli")
            except Exception:  # noqa: BLE001
                pass
    return {**result, "revision": record.revision, "changed": existing != project}
