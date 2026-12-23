import hashlib
import json
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from http.client import HTTPSConnection

from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections, transaction

from workspace.models import Workspace, ReminderSent


def notices(workspace, today):
    users = {p["id"]: p.get("wecomId") for p in workspace.people}
    for project in workspace.projects:
        for task in project["tasks"]:
            try:
                start = date.fromisoformat(task.get("start"))
                end = date.fromisoformat(task.get("end"))
            except (ValueError, TypeError):
                continue
            if today < start or end < start:
                continue
            title = "交付逾期提醒" if today > end else "今日交付提醒" if today == end else "交付进度提醒"
            uploaded = {a["item"] for a in task.get("deliveryAttachments", [])}
            missing = [x.strip() for x in task["deliverables"] if x.strip() and x not in uploaded]
            if not missing:
                continue
            for owner in set(task.get("ownerIds", [])):
                uid = users.get(owner)
                if not uid or uid.lower() == "@all":
                    continue
                key = json.dumps([project["id"], task["id"], owner]).encode()
                content = (f"【{title}】{project['name'][:100]}\n"
                           f"节点：{task['name'][:100]}\n截止日期：{end}\n"
                           f"请在 TIMELINE 上传附件并保存，尚缺 {len(missing)} 项："
                           + "、".join(missing))
                if len(content.encode()) > 2000:
                    content = content.encode()[:1996].decode(errors="ignore") + "…"
                yield hashlib.sha256(key).hexdigest(), uid, content


def send(key, text, users):
    conn = HTTPSConnection("qyapi.weixin.qq.com", timeout=12)
    try:
        body = {"msgtype": "text", "text": {"content": text, "mentioned_list": users}}
        conn.request("POST", "/cgi-bin/webhook/send?key=" + key,
                     json.dumps(body, ensure_ascii=False).encode(), {"Content-Type": "application/json"})
        resp = conn.getresponse()
        if resp.status != 200 or json.loads(resp.read()).get("errcode") != 0:
            raise CommandError("企业微信未接受消息，请检查机器人配置")
    finally:
        conn.close()


def run(today, key):
    workspace = Workspace.objects.filter(pk=1).first()
    if not workspace:
        return 0
    ReminderSent.objects.filter(day__lt=today - timedelta(days=30)).delete()
    sent = set(ReminderSent.objects.filter(day=today).values_list("fingerprint", flat=True))
    groups = {}
    for fingerprint, uid, text in notices(workspace, today):
        if fingerprint not in sent:
            groups.setdefault(text, []).append((fingerprint, uid))
    for text, entries in list(groups.items())[:15]:
        with transaction.atomic():
            users = []
            for fingerprint, uid in sorted(entries):
                _, created = ReminderSent.objects.get_or_create(day=today, fingerprint=fingerprint)
                if created:
                    users.append(uid)
            if users:
                send(key, text, sorted(set(users)))
    return len(groups)


class Command(BaseCommand):
    def handle(self, **options):
        url = os.getenv("WECOM_WEBHOOK", "")
        if not url:
            self.stdout.write("未配置 WECOM_WEBHOOK，群提醒未启用")
            return
        match = re.fullmatch(r"https://qyapi\.weixin\.qq\.com/cgi-bin/webhook/send\?key=([a-zA-Z0-9_-]+)", url)
        if not match:
            raise CommandError("请配置有效的企业微信群机器人 Webhook")
        self.stdout.write("群提醒已启用，每天北京时间 09:00 起检查")
        while True:
            now = datetime.now(timezone(timedelta(hours=8)))
            if now.hour >= 9:
                close_old_connections()
                try:
                    run(now.date(), match[1])
                except Exception as exc:
                    self.stderr.write(f"提醒失败，5 分钟后重试 ({type(exc).__name__})")
            time.sleep(300)
