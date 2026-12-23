from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from workspace.auth import generate_reset_code
from workspace.models import Account


class Command(BaseCommand):
    help = "在服务器本机为管理员生成一次性密码重置码"

    def add_arguments(self, parser):
        parser.add_argument("username")

    @transaction.atomic
    def handle(self, username, **options):
        account = Account.objects.select_for_update().filter(username=username, active=True, role="admin").first()
        if not account:
            raise CommandError("未找到已启用的管理员账号")
        self.stdout.write(generate_reset_code(account))
