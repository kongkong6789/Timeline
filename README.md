# Timeline 多项目排期

Vue 3 与 Vite 提供界面，Django 提供 JSON API，MySQL 8.4 持久化工作区。Docker Compose 配置用于本机运行，页面入口绑定到本机回环地址。

## 启动

安装并启动 Docker Desktop，在当前目录执行 `docker compose up --build`，然后打开 [Timeline](http://127.0.0.1:5173)。首次请求会载入原型演示数据。停止服务可执行 `docker compose down`，数据库保存在命名卷中。

## 工作区

- 月、周、日和自定义日期范围视图，可按项目筛选。
- 项目列表、搜索、状态筛选、项目设置和节假日。
- 任务、交付物、备注、前置任务、工作日推算与职能人天。
- 权限矩阵配置、成员添加与角色分配。应用沿用原型的单工作区模式，矩阵是可编辑配置。
- Excel 日历导出（.xlsx）、PDF 直接下载、浏览器打印、恢复演示数据。
- 保留浏览器端 `window.TimelineMCP` 和 `timeline:mcp-write` 事件。加载完工作区后，调用 `await window.TimelineMCP.writeTimeline(payload)` 可按原型协议导入数据并等待保存。

## 总TIMELINE

侧栏的「总TIMELINE」提供独立项目库。可维护分类任务排期、日期与渠道传播矩阵，并导出当前表格至 Excel。双击表格单元格编辑，文本框可用 Ctrl+Enter 保存、Esc 取消。传播规划最多 120 天。

## Django API

`GET /api/workspace/` 返回 `revision`、`projects` 与 `permissions`，并设置 CSRF cookie。`PUT /api/workspace/` 接收同样的结构，写入时应携带 CSRF token 和最近读取的版本号。HTTP 409 表示已有其他写入，请读取最新数据后再提交。导航和日期视图偏好存放在当前浏览器中。

本机开发可以在后端目录设置 `MYSQL_HOST`、`MYSQL_DATABASE`、`MYSQL_USER`、`MYSQL_PASSWORD`，安装 `requirements.txt`，运行 `python manage.py migrate` 和 `python manage.py runserver`。在前端目录运行 `npm ci` 和 `npm run dev`。如果更改 Vite 端口，用 Django 环境变量 `TIMELINE_TRUSTED_ORIGINS` 设置前端来源。临时测试可以设置 `TIMELINE_SQLITE=1` 后运行 `python manage.py test workspace`。

## AI 分析项目文件与 MCP 写入

Timeline 提供本地 stdio MCP 服务。先运行 `docker compose up --build -d`。支持本地 MCP 的客户端可导入 [配置示例](mcp-config.example.json)。如果项目移到其他位置，将配置中的 Compose 文件路径换成实际绝对路径。

### 本机固定配置（暂无登录，免 Docker）

[Docker 起不来或没登录时] 直接导入 [mcp-config.local.json](mcp-config.local.json)：它用本机 `.venv\Scripts\python.exe` 跑 `backend/manage.py timeline_mcp`，`TIMELINE_SQLITE=1` 走 `backend/dev.sqlite3`，不需要登录或 Docker。已合并进 `~/.workbuddy/mcp.json` 的 `mcpServers.timeline`（首次使用让 WorkBuddy 在连接器页点一次信任）。

### 总TIMELINE：聊天记录 / 文件 / 链接 → 排期

用户可以把聊天记录（直接粘贴）、本地文件路径（`.pdf / .docx / .xlsx / .txt / .md / .csv`）或网页链接丢给 AI，由 AI 抽成「总TIMELINE」独立项目并写入（与项目日历互不影响）。

- `timeline_read_source`：读来源。`type='text'` 读聊天记录；`type='path'` 读本地文件（自动抽取文本）；`type='url'` 读链接（需要登录的链接会提示改用粘贴）。
- `timeline_list_total_timeline`：列出总TIMELINE已有项目与业务类别。
- `timeline_preview_total_timeline`：校验并预览（不写入），返回任务数、类别、超期项与传播规划天数。
- `timeline_write_total_timeline`：写入总TIMELINE，返回 `total_timeline_url`（形如 `http://127.0.0.1:5173/?page=production&total=<项目ID>`，打开直达该项目）。
- 业务类别只能是：商务部分 / 视频 / 设计 / 策划文案 / 周边物料 / 线下物料 / 传播；日期 `YYYY-MM-DD`。重复提交相同内容幂等，覆盖已有项目需显式 `replace_existing=true`。

Codex CLI 也可用以下命令注册服务。注册后开启新对话，确认客户端发现了 `timeline`。

```powershell
codex mcp add timeline -- docker compose -f D:/Niffler/timeline/compose.yaml exec -T backend python manage.py timeline_mcp
```

把项目资料交给已连接的 AI 客户端，例如制作 Brief、排期表、交付清单和会议纪要。文件由客户端读取，MCP 接收结构化排期。

> 请分析我附上的项目资料，提取项目名称、启动日、交付日、任务、工作日工期、前置依赖和交付物。按此次项目组织专属 phases，为每项任务指定 phase，并把关键提交、确认或交付标记为 milestone。每项任务标注来源，把估算或冲突写入备注。调用 timeline_preview_schedule 检查排期。如果没有关键日期或交付冲突，调用 timeline_write_schedule 写入新项目，并返回项目日历链接。如有冲突先告诉我。

- `timeline_list_projects` 列出已有项目，便于核对目标。
- `timeline_preview_schedule` 计算逐项日期和超期结果，保持数据库不变。
- `timeline_write_schedule` 写入 MySQL，并返回定位到项目与首个排期月份的链接。也可刷新现有页面后从项目列表打开。
- 对同一项目重复提交相同内容可以安全重试。提交不同内容时，复用 `project_key` 并显式传 `replace_existing=true` 会替换该项目的排期。已有项目的手动修改会随该项目排期一并替换。
- 工期按工作日计算，跳过周末和项目假期。文件中的预计开始日期作为下限，前置任务结束后才能开始后续任务。

协议实现使用 [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)。
