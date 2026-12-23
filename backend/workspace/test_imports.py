from django.test import TestCase

from .models import Workspace
from .schedule_import import import_schedule


class ScheduleImportTests(TestCase):
    def setUp(self):
        self.payload = {
            "project_key": "test-import",
            "name": "新片排期",
            "start_date": "2026-12-11",
            "deadline": "2026-12-18",
            "holidays": ["2026-12-14"],
            "source_files": ["制作计划.xlsx"],
            "tasks": [
                {"key": "review", "name": "客户审核", "depends_on": ["draft"], "role": "client"},
                {"key": "draft", "name": "初稿"},
            ],
        }

    def test_preview_is_read_only_and_schedules_dependencies(self):
        preview = import_schedule(self.payload, preview=True)
        self.assertEqual(preview["tasks"][1]["start"], "2026-12-15")
        self.assertEqual(preview["tasks"][1]["personDays"], 0)
        self.assertFalse(Workspace.objects.exists())

    def test_import_is_idempotent_and_preserves_permissions(self):
        first = import_schedule(self.payload)
        record = Workspace.objects.get(pk=1)
        count = len(record.projects)
        second = import_schedule(self.payload)
        record.refresh_from_db()
        self.assertEqual(first["project_id"], second["project_id"])
        self.assertEqual(first["revision"], second["revision"])
        self.assertEqual(len(record.projects), count)
        self.assertTrue(record.permissions["roles"])

    def test_invalid_dependency_does_not_write(self):
        self.payload["tasks"][1]["depends_on"] = ["review"]
        with self.assertRaisesRegex(ValueError, "循环"):
            import_schedule(self.payload)
        self.assertFalse(Workspace.objects.exists())


    def test_project_specific_phases_and_milestones(self):
        self.payload["phases"] = [{"key": "storyboard", "name": "动态分镜"}]
        self.payload["tasks"][0].update(phase="storyboard", milestone=True)
        self.payload["tasks"][1]["phase"] = "storyboard"
        preview = import_schedule(self.payload, preview=True)
        self.assertEqual(preview["phases"][0]["name"], "动态分镜")
        self.assertTrue(preview["tasks"][1]["milestone"])
        import_schedule(self.payload)
        project = Workspace.objects.get(pk=1).projects[-1]
        self.assertEqual(project["phases"][0]["id"], "storyboard")

    def test_undefined_phase_is_rejected(self):
        self.payload["phases"] = [{"key": "storyboard", "name": "动态分镜"}]
        with self.assertRaisesRegex(ValueError, "未定义阶段"):
            import_schedule(self.payload)
        self.assertFalse(Workspace.objects.exists())

    def test_weekend_and_holidays_are_skipped_in_duration(self):
        payload = {
            "project_key": "test-holiday",
            "name": "跨元旦排期",
            "start_date": "2026-12-28",
            "deadline": "2027-01-06",
            "tasks": [{"key": "a", "name": "跨元旦任务", "earliest_start": "2026-12-31", "duration": 3}],
        }
        preview = import_schedule(payload, preview=True)
        task = preview["tasks"][0]
        # 12-31 周四(1) → 1-1 元旦跳过 → 1-2/1-3 周末 → 1-4 周一(2) → 1-5 周二(3)
        self.assertEqual((task["start"], task["end"]), ("2026-12-31", "2027-01-05"))
        self.assertFalse(preview["overdue"])
        project = import_schedule(payload)
        record = Workspace.objects.get(pk=1).projects[-1]
        self.assertIn("2027-01-01", record["holidays"])
        self.assertIn("2027-02-08", record["holidays"])  # 2027 春节
        self.assertEqual(project["planned_end"], "2027-01-05")

    def test_deadline_on_holiday_is_overdue(self):
        payload = {
            "project_key": "test-holiday-deadline",
            "name": "截止日落在元旦",
            "start_date": "2026-12-28",
            "deadline": "2027-01-01",
            "tasks": [{"key": "a", "name": "跨元旦任务", "earliest_start": "2026-12-28", "duration": 5}],
        }
        preview = import_schedule(payload, preview=True)
        self.assertEqual(preview["planned_end"], "2027-01-04")
        self.assertTrue(preview["overdue"])
