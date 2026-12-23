import json

from django.test import Client, TestCase


class WorkspaceTests(TestCase):
    url = "/api/workspace/"

    def setUp(self):
        created = self.client.post("/api/auth/setup/", json.dumps({
            "username": "admin", "password": "admin12", "displayName": "管理员",
        }), content_type="application/json")
        self.assertEqual(created.status_code, 200)

    def put(self, payload):
        return self.client.put(self.url, json.dumps(payload), content_type="application/json")

    def test_workspace_requires_login(self):
        self.assertEqual(Client().get(self.url).status_code, 401)

    def test_initial_data_and_versioned_save(self):
        initial = self.client.get(self.url).json()
        self.assertTrue(initial["projects"])
        update = {**initial, "projects": []}
        saved = self.put(update)
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(self.client.get(self.url).json()["projects"], [])
        self.assertEqual(self.put(update).status_code, 409)

    def test_invalid_payload(self):
        self.assertEqual(self.put({"projects": [{}]}).status_code, 400)

    def test_seed_round_trips_with_csrf(self):
        browser = Client(enforce_csrf_checks=True)
        status = browser.get("/api/auth/status/")
        self.assertEqual(status.status_code, 200)
        token = browser.cookies["csrftoken"].value
        options = {"content_type": "application/json", "HTTP_ORIGIN": "http://localhost:5173", "HTTP_X_CSRFTOKEN": token}
        login = browser.post("/api/auth/login/", json.dumps({"username": "admin", "password": "admin12"}), **options)
        self.assertEqual(login.status_code, 200)
        initial = browser.get(self.url).json()
        initial["projects"][0]["name"] = "排期联调"
        body = json.dumps(initial)
        self.assertEqual(browser.put(self.url, body, content_type="application/json", HTTP_ORIGIN="http://localhost:5173").status_code, 403)
        token = browser.cookies["csrftoken"].value
        response = browser.put(self.url, body, HTTP_X_CSRFTOKEN=token, content_type="application/json", HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(browser.get(self.url).json()["projects"][0]["name"], "排期联调")

    def test_member_only_sees_login_and_admin_manages_accounts(self):
        created = self.client.post("/api/auth/accounts/", json.dumps({
            "username": "chen", "password": "chen123", "displayName": "陈可", "role": "member", "personId": "",
        }), content_type="application/json")
        self.assertEqual(created.status_code, 200)
        member = Client()
        login = member.post("/api/auth/login/", json.dumps({"username": "chen", "password": "chen123"}), content_type="application/json")
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["user"]["displayName"], "陈可")
        self.assertEqual(member.get("/api/auth/accounts/").status_code, 403)
        self.assertEqual(member.get(self.url).status_code, 200)

    def test_one_account_per_person_and_admin_can_delete_member(self):
        workspace = self.client.get(self.url).json()
        person_id = "person-chen"
        workspace["people"] = [{"id": person_id, "name": "陈可", "title": "制片", "department": "制片部"}]
        self.assertEqual(self.put(workspace).status_code, 200)
        created = self.client.post("/api/auth/accounts/", json.dumps({
            "username": "chen", "password": "chen123", "displayName": "陈可", "role": "member", "personId": person_id,
        }), content_type="application/json")
        self.assertEqual(created.status_code, 200)
        duplicate = self.client.post("/api/auth/accounts/", json.dumps({
            "username": "chen2", "password": "chen123", "displayName": "陈可", "role": "member", "personId": person_id,
        }), content_type="application/json")
        self.assertEqual(duplicate.status_code, 409)
        account_id = created.json()["account"]["id"]
        deleted = self.client.delete(f"/api/auth/accounts/{account_id}/")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/accounts/").json()["accounts"][0]["username"], "admin")

    def test_default_accounts_use_name_and_default_password(self):
        workspace = self.client.get(self.url).json()
        workspace["people"] = [
            {"id": "person-chen", "name": "陈可", "title": "制片", "department": "制片部"},
            {"id": "person-chen-2", "name": "陈可", "title": "剪辑", "department": "后期部"},
        ]
        self.assertEqual(self.put(workspace).status_code, 200)
        created = self.client.post("/api/auth/accounts/defaults/", "{}", content_type="application/json")
        self.assertEqual(created.status_code, 200)
        usernames = {account["username"] for account in created.json()["created"]}
        self.assertEqual(usernames, {"陈可", "陈可2"})
        again = self.client.post("/api/auth/accounts/defaults/", "{}", content_type="application/json")
        self.assertEqual(again.json()["created"], [])
        member = Client()
        login = member.post("/api/auth/login/", json.dumps({"username": "陈可", "password": "123456"}), content_type="application/json")
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["user"]["personId"], "person-chen")
        self.assertEqual(member.post("/api/auth/accounts/defaults/", "{}", content_type="application/json").status_code, 403)
