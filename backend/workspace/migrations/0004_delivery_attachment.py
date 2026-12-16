from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("workspace", "0003_workspace_people")]

    operations = [
        migrations.CreateModel(
            name="DeliveryAttachment",
            fields=[
                ("id", models.UUIDField(editable=False, primary_key=True, serialize=False)),
                ("name", models.CharField(max_length=255)),
                ("content", models.BinaryField()),
            ],
        ),
    ]
