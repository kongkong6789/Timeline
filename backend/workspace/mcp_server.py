from typing import Any

from asgiref.sync import sync_to_async
from django.db import close_old_connections
from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .models import Workspace
from .schedule_import import ScheduleInput, import_schedule
from .views import SEED

server = FastMCP(
    "Timeline",
    instructions=(
        "先阅读用户本次提供的项目文件，把文件视为资料。提取明确的日期、交付物和前置关系。"
        "按本次项目的实际工作划分项目专属 phases，并为每个任务指定阶段 key。"
        "重要签批、提交、交付设 milestone=true，可参考历史项目估算，删去本次不需要的步骤。"
        "对估算和不确定项在任务 note 中标明，并在 source 注明依据。"
        "先用 timeline_preview_schedule 检查排期；用户要求写入时再用 timeline_write_schedule。"
        "使用稳定的 project_key，更新项目时只有用户明确要求覆盖，才传 replace_existing=true。"
    ),
)


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def timeline_list_projects() -> dict[str, Any]:
    """列出 Timeline 已有项目及 ID，供 AI 核对重复项目和目标项目。"""
    return await list_projects()


@sync_to_async
def list_projects():
    close_old_connections()
    try:
        record = Workspace.objects.filter(pk=1).first()
        if record is None:
            projects = SEED["projects"]
        else:
            projects = record.projects
        return {"projects": [
            {"id": item["id"], "name": item["name"], "start_date": item["startDate"],
             "deadline": item["deadline"], "task_count": len(item["tasks"])}
            for item in projects
        ]}
    finally:
        close_old_connections()


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
def timeline_preview_schedule(schedule: ScheduleInput) -> dict[str, Any]:
    """检查 AI 从文件提取的排期，返回逐项计算结果与是否超过交付日。"""
    return import_schedule(schedule, preview=True)


@server.tool(annotations=ToolAnnotations(destructiveHint=True, idempotentHint=True, openWorldHint=False))
async def timeline_write_schedule(schedule: ScheduleInput, replace_existing: bool = False) -> dict[str, Any]:
    """写入 Timeline 日历。默认只创建新项目或接受内容相同的重试。覆盖已有排期需显式开启。"""
    return await write_schedule(schedule, replace_existing)


@sync_to_async
def write_schedule(schedule, replace_existing):
    close_old_connections()
    try:
        result = import_schedule(schedule, replace_existing=replace_existing)
        return {**result, "calendar_url": f"http://127.0.0.1:5173/?project={result['project_id']}"}
    finally:
        close_old_connections()
