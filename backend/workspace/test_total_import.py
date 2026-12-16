from django.test import TestCase

from .models import Workspace
from .total_import import import_total_timeline
from .total_mcp import TotalTimelineInput


class TotalTimelineImportTests(TestCase):
    payload = dict(
        project_id="TT-TEST-001",
        name="测试项目",
        brand="IHG",
        start_date="2026-12-11",
        end_date="2027-01-12",
        tasks=[
            dict(name="编曲改编完成", category="视频", deadline="2026-12-11"),
            dict(name="交片", category="视频", deadline="2027-01-12"),
        ],
    )

    def test_preview_is_read_only(self):
        preview = import_total_timeline(TotalTimelineInput(**self.payload), preview=True)
        self.assertEqual(preview["task_count"], 2)
        self.assertEqual(preview["plan_days"], 33)
        self.assertEqual(preview["project"]["tasks"][0]["subcategory"], "编曲改编完成")
        self.assertFalse(Workspace.objects.exists())

    def test_write_is_idempotent_and_replaceable(self):
        first = import_total_timeline(TotalTimelineInput(**self.payload))
        second = import_total_timeline(TotalTimelineInput(**self.payload))
        self.assertTrue(first["changed"])
        self.assertFalse(second["changed"])
        self.assertEqual(first["revision"], second["revision"])

        updated = {**self.payload, "name": "改名"}
        third = import_total_timeline(TotalTimelineInput(**updated), replace_existing=True)
        self.assertTrue(third["changed"])
        self.assertEqual(Workspace.objects.get(pk=1).total_timeline[0]["name"], "改名")

    def test_rejects_unknown_category_and_bad_dates(self):
        bad_category = {**self.payload, "tasks": [dict(name="x", category="不存在")]}
        with self.assertRaises(ValueError):
            TotalTimelineInput(**bad_category)
        bad_date = {**self.payload, "tasks": [dict(name="x", category="视频", deadline="2026-13-40")]}
        with self.assertRaises(ValueError):
            TotalTimelineInput(**bad_date)
