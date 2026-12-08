from django.core.management.base import BaseCommand

from workspace.mcp_server import server


class Command(BaseCommand):
    help = "Run the local Timeline MCP server over stdio."
    requires_system_checks = []

    def handle(self, *args, **options):
        server.run(transport="stdio")
