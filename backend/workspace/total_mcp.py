"""MCP 支持：把聊天记录 / 文件 / 链接自动解析成「总TIMELINE」项目并写入。

流程（由 MCP 客户端里的 AI 执行）：
  用户贴来聊天记录 / 文件路径 / 链接
    → timeline_read_source(...)   读来源（文件抽文本、链接取正文）
    → 抽取项目名称、起止日期、任务条目、业务类别、上线时间、制作 Deadline
    → timeline_preview_total_timeline(...)   校验并预览
    → timeline_write_total_timeline(...)     写入总TIMELINE（独立项目库，不动项目日历）
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from asgiref.sync import sync_to_async
from django.db import close_old_connections
from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .total_import import (
    DEFAULT_CATEGORIES,
    TotalTimelineInput,
    fetch_url,
    import_total_timeline,
    list_total_timeline,
)

MAX_TEXT = 30000


def _strip_noise(text: str) -> str:
    text = text.replace("\ufeff", "").replace("\u200b", "")
    lines = [line.rstrip() for line in text.splitlines()]
    out = []
    blank = 0
    for line in lines:
        if not line.strip():
            blank += 1
            if blank > 2:
                continue
        else:
            blank = 0
        out.append(line)
    return "\n".join(out).strip()


def _pdf_text(path: Path) -> str:
    """无第三方依赖的 PDF 文本抽取。

    解压所有对象流；若字体带 ToUnicode CMap，就把 Identity-H 双字节码映射成中文；
    没有 CMap 的字面量按 latin-1 读出。CJK 部首兼容字做 NFKC 归一化。
    """
    import unicodedata
    import zlib

    data = path.read_bytes()

    def object_stream(ref: int) -> bytes | None:
        match = re.search(rb"\n%d 0 obj\s*<<.*?>>\s*stream\r?\n(.*?)endstream" % ref, data, re.S)
        if not match:
            return None
        raw = match.group(1)
        try:
            return zlib.decompress(raw)
        except Exception:  # noqa: BLE001
            return raw

    def to_unicode_map(ref: int) -> dict[int, str]:
        content = object_stream(ref)
        if not content:
            return {}
        text = content.decode("latin-1", errors="ignore")
        mapping: dict[int, str] = {}
        for block in re.findall(r"beginbfrange(.*?)endbfrange", text, re.S):
            for a, b, c in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
                lo, hi, base = int(a, 16), int(b, 16), int(c, 16)
                for code in range(lo, hi + 1):
                    value = base + (code - lo)
                    mapping[code] = chr(value) if value < 0x110000 else "\ufffd"
        for block in re.findall(r"beginbfchar(.*?)endbfchar", text, re.S):
            for a, b in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
                mapping[int(a, 16)] = "".join(chr(int(b[i:i + 4], 16)) for i in range(0, len(b), 4))
        return mapping

    # 字体名（/C1 等）→ ToUnicode 映射。只认带 ToUnicode 的字体做 Identity-H 解码。
    font_maps: dict[str, dict[int, str]] = {}
    for block in re.findall(rb"/Font\s*<<(.*?)>>", data, re.S):
        for name, ref in re.findall(rb"/([A-Za-z0-9]+)\s+(\d+)\s+0\s+R", block):
            obj = re.search(rb"\n%s 0 obj\s*(<<.*?>>)" % ref, data, re.S)
            if not obj:
                continue
            link = re.search(rb"/ToUnicode\s+(\d+)\s+0\s+R", obj.group(1))
            if link:
                font_maps[name.decode()] = to_unicode_map(int(link.group(1)))

    def decode_identity(raw: bytes, table: dict[int, str]) -> str:
        out, i = [], 0
        while i + 1 < len(raw):
            code = raw[i] << 8 | raw[i + 1]
            out.append(table.get(code, ""))
            i += 2
        return "".join(out)

    def literal(raw: bytes) -> str:
        raw = re.sub(rb"\\([()\\])", rb"\1", raw)
        return raw.decode("latin-1")

    def decode_run(segment: bytes, current_font: str) -> str:
        table = font_maps.get(current_font, {})
        pieces = []
        for token in re.finditer(rb"\((.*?)\)|<([0-9A-Fa-f\s]+)>", segment, re.S):
            if token.group(1) is not None:
                pieces.append(literal(token.group(1)))
            else:
                hex_text = re.sub(rb"\s+", b"", token.group(2))
                if len(hex_text) % 2:
                    hex_text += b"0"
                raw = bytes.fromhex(hex_text.decode())
                pieces.append(decode_identity(raw, table) if table else "")
        return "".join(pieces)

    # 括号字符串扫描器：正确处理 \( \) \\ 以及 PDF 的八进制转义 \010
    def scan_strings(segment: bytes) -> list[tuple[int, bytes]]:
        found = []
        i, length = 0, len(segment)
        while i < length:
            char = segment[i]
            if char == 0x28:  # (
                depth, j = 1, i + 1
                buf = bytearray()
                while j < length and depth:
                    c = segment[j]
                    if c == 0x5C and j + 1 < length:  # backslash
                        nxt = segment[j + 1]
                        if nxt in b"()\\":
                            buf.append(nxt)
                            j += 2
                            continue
                        if 0x30 <= nxt <= 0x37:  # octal up to 3 digits
                            k, value = j + 1, 0
                            while k < length and k < j + 4 and 0x30 <= segment[k] <= 0x37:
                                value = value * 8 + segment[k] - 0x30
                                k += 1
                            buf.append(value & 0xFF)
                            j = k
                            continue
                        buf.append(nxt)
                        j += 2
                        continue
                    if c == 0x28:
                        depth += 1
                    elif c == 0x29:
                        depth -= 1
                        if not depth:
                            j += 1
                            break
                    buf.append(c)
                    j += 1
                found.append((i, bytes(buf)))
                i = j
            elif char == 0x3C and i + 1 < length and segment[i + 1] != 0x3C:  # <hex> not <<
                end = segment.find(b">", i + 1)
                if end < 0:
                    break
                hex_text = re.sub(rb"\s+", b"", segment[i + 1:end])
                if len(hex_text) % 2:
                    hex_text += b"0"
                if hex_text:
                    found.append((i, bytes.fromhex(hex_text.decode())))
                i = end + 1
            else:
                i += 1
        return found

    def text_show(segment: bytes, font: str) -> str:
        table = font_maps.get(font, {})
        pieces: list[str] = []
        for _, raw in scan_strings(segment):
            pieces.append(decode_identity(raw, table) if table else raw.decode("latin-1", errors="ignore"))
        return "".join(pieces)

    lines: list[str] = []
    for match in re.finditer(rb"stream\r?\n(.*?)endstream", data, re.S):
        try:
            content = zlib.decompress(match.group(1))
        except Exception:  # noqa: BLE001
            continue
        # 只处理页面内容流：必须含文本定位/绘图操作符；ICC 配置、字体文件里的 "BT" 不算
        if not re.search(rb"\bTj\b|\bTJ\b", content):
            continue
        if b"BT" not in content or b"/Type" in content[:200]:
            continue
        # 每个 BT 块通常只画一个字符；用 "1 0 0 1 x y cm" 平移 + Tm 偏移换算绝对坐标，
        # 再把同一高度的字按 x 排序拼成一行。
        rows: dict[int, list[tuple[float, str]]] = {}
        cm_x = cm_y = 0.0
        token_iter = re.finditer(
            rb"([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) cm|\bBT\b(.*?)\bET\b",
            content, re.S,
        )
        for token in token_iter:
            if token.group(1) is not None:
                if (token.group(1), token.group(2), token.group(3), token.group(4)) == (b"1", b"0", b"0", b"1"):
                    cm_x, cm_y = float(token.group(5)), float(token.group(6))
                continue
            body = token.group(7)
            current_font = ""
            line_parts: list[str] = []
            for op in re.finditer(
                rb"/([A-Za-z0-9]+)\s+[\d.\-]+\s+Tf|(\[.*?\])\s*TJ|(\(.*?\)|<[0-9A-Fa-f\s]+>)\s*Tj",
                body, re.S,
            ):
                if op.group(1):
                    current_font = op.group(1).decode()
                elif op.group(2) is not None:
                    line_parts.append(text_show(op.group(2), current_font))
                elif op.group(3) is not None:
                    line_parts.append(text_show(op.group(3), current_font))
            text_part = "".join(line_parts).strip()
            if not text_part:
                continue
            matrix = re.search(
                rb"([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) Tm",
                body,
            )
            x = cm_x + (float(matrix.group(5)) if matrix else 0.0)
            y = cm_y + (float(matrix.group(6)) if matrix else 0.0)
            rows.setdefault(round(y), []).append((x, text_part))
        for y in sorted(rows, reverse=True):
            lines.append("".join(part for _, part in sorted(rows[y])))
    text = unicodedata.normalize("NFKC", "\n".join(lines))
    text = re.sub(r"[ \t]{2,}", " ", text)
    text = re.sub(r"\n{2,}", "\n", text)
    return text.strip()


def _docx_text(path: Path) -> str:
    import zipfile
    from xml.etree import ElementTree

    with zipfile.ZipFile(path) as archive:
        xml = archive.read("word/document.xml")
    root = ElementTree.fromstring(xml)
    ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    lines = []
    for paragraph in root.iter(f"{ns}p"):
        parts = [node.text or "" for node in paragraph.iter(f"{ns}t")]
        if parts:
            lines.append("".join(parts))
    return "\n".join(lines)


def _xlsx_text(path: Path) -> str:
    """读取首个工作表，输出「行：单元格 | 单元格」的文本。"""
    import zipfile
    from xml.etree import ElementTree

    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        shared: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ElementTree.fromstring(archive.read("xl/sharedStrings.xml"))
            ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
            for item in root.iter(f"{ns}si"):
                shared.append("".join(node.text or "" for node in item.iter(f"{ns}t")))
        sheet_name = next((name for name in names if re.fullmatch(r"xl/worksheets/sheet1\.xml", name)), None)
        if not sheet_name:
            return ""
        root = ElementTree.fromstring(archive.read(sheet_name))
        ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
        lines = []
        for row in root.iter(f"{ns}row"):
            cells = []
            for cell in row.iter(f"{ns}c"):
                kind = cell.get("t", "")
                value = cell.find(f"{ns}v")
                if value is None:
                    inline = cell.find(f"{ns}is")
                    text = "".join(node.text or "" for node in inline.iter(f"{ns}t")) if inline is not None else ""
                elif kind == "s":
                    try:
                        text = shared[int(value.text)]
                    except Exception:  # noqa: BLE001
                        text = value.text or ""
                else:
                    text = value.text or ""
                cells.append(text.strip())
            if any(cells):
                lines.append(" | ".join(cells))
        return "\n".join(lines)


def _plain_text(path: Path) -> str:
    raw = path.read_bytes()
    for encoding in ("utf-8", "utf-16", "gb18030", "latin-1"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="ignore")


def read_local_file(path_text: str, max_chars: int = MAX_TEXT) -> dict[str, Any]:
    path = Path(path_text).expanduser()
    if not path.exists():
        return {"path": path_text, "ok": False, "error": "文件不存在"}
    suffix = path.suffix.lower()
    try:
        if suffix == ".pdf":
            text = _pdf_text(path)
        elif suffix == ".docx":
            text = _docx_text(path)
        elif suffix in (".xlsx", ".xlsm"):
            text = _xlsx_text(path)
        elif suffix in (".txt", ".md", ".csv", ".json", ".log"):
            text = _plain_text(path)
        else:
            # 图片 / 其他二进制：给 MCP 客户端留路径，由 AI 自己读取
            return {"path": str(path), "ok": True, "kind": "binary", "size": path.stat().st_size,
                    "note": "该类型无法直接抽文本，图片请让 AI 客户端直接读取该路径。"}
        text = _strip_noise(text)
        return {"path": str(path), "ok": True, "kind": suffix.lstrip("."), "size": path.stat().st_size,
                "char_count": len(text), "text": text[:max_chars], "truncated": len(text) > max_chars}
    except Exception as exc:  # noqa: BLE001
        return {"path": str(path), "ok": False, "error": f"解析失败：{exc}"}


def build_server(instructions: str | None = None) -> FastMCP:
    server = FastMCP("Timeline", instructions=instructions)

    @server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=True))
    async def timeline_read_source(
        type: str,
        text: str = "",
        path: str = "",
        url: str = "",
        max_chars: int = 12000,
    ) -> dict[str, Any]:
        """读取用户提供的来源，返回可用来抽取排期的文本。

        type='text'：text 填聊天记录 / 粘贴内容；type='path'：path 填本地文件绝对路径（pdf/docx/xlsx/txt/md/csv）；
        type='url'：url 填网页链接（需要登录的链接会提示改用粘贴正文）。
        """
        kind = (type or "").strip().lower()
        if kind == "text":
            content = _strip_noise(text or "")
            return {"type": "text", "ok": True, "char_count": len(content), "text": content[:max_chars],
                    "truncated": len(content) > max_chars}
        if kind == "path":
            result = await sync_to_async(read_local_file, thread_sensitive=True)(path, max_chars)
            result["type"] = "path"
            return result
        if kind == "url":
            result = await sync_to_async(fetch_url, thread_sensitive=True)(url)
            result["type"] = "url"
            if result.get("ok") and len(result.get("excerpt", "")) > max_chars:
                result["excerpt"] = result["excerpt"][:max_chars]
                result["truncated"] = True
            return result
        return {"ok": False, "error": "type 只能是 text / path / url"}

    @server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
    def timeline_list_total_timeline() -> dict[str, Any]:
        """列出已存在的总TIMELINE 项目，供 AI 核对重复项目与目标项目。"""
        close_old_connections()
        try:
            return {"projects": list_total_timeline(),
                    "categories": {k: v for k, v in DEFAULT_CATEGORIES.items()}}
        finally:
            close_old_connections()

    @server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
    def timeline_list_people() -> dict[str, Any]:
        """列出工作区人员（姓名 / 职位 / 部门 / 人员 id），供 AI 把负责人姓名对应到任务 owner 上。"""
        close_old_connections()
        try:
            from .models import Workspace

            record = Workspace.objects.filter(pk=1).first()
            people = [p for p in ((record.people if record else None) or []) if isinstance(p, dict)]
            return {"people": [
                {"id": p.get("id", ""), "name": p.get("name", ""), "title": p.get("title", ""),
                 "titleEnglish": p.get("titleEnglish", ""), "department": p.get("department", "")}
                for p in people
            ]}
        finally:
            close_old_connections()

    @server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
    def timeline_preview_total_timeline(project: TotalTimelineInput) -> dict[str, Any]:
        """校验并预览一个总TIMELINE 项目（不写入）。返回任务数、类别、超期项、传播规划天数与 non_workday_deadlines（落在周末/节假日的 deadline，提醒这些日期不算工作日）。

        owner 字段写负责人姓名即可，后端会自动匹配工作区人员并把 ownerId 填上（匹配不到保留原文）。
        """
        close_old_connections()
        try:
            return import_total_timeline(project, preview=True)
        finally:
            close_old_connections()

    @server.tool(annotations=ToolAnnotations(destructiveHint=True, idempotentHint=True, openWorldHint=False))
    async def timeline_write_total_timeline(project: TotalTimelineInput, replace_existing: bool = False) -> dict[str, Any]:
        """写入总TIMELINE 独立项目库。默认只创建新项目或接受内容相同的重试；覆盖已有项目需显式 replace_existing=true。"""
        return await _write_total(project, replace_existing)

    @sync_to_async
    def _write_total(project, replace_existing):
        close_old_connections()
        try:
            result = import_total_timeline(project, replace_existing=replace_existing)
            return {**result, "total_timeline_url": f"http://127.0.0.1:5173/?page=production&total={result['project_id']}"}

        finally:
            close_old_connections()

    return server
