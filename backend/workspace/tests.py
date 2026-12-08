import json

from django.test import TestCase


class WorkspaceTests(TestCase):
    url = "/api/workspace/"

    def put(self, payload):
        return self.client.put(self.url, json.dumps(payload), content_type="application/json")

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
        from django.test import Client

        browser = Client(enforce_csrf_checks=True)
        initial = browser.get(self.url).json()
        initial["projects"][0]["name"] = "排期联调"
        options = {"content_type": "application/json", "HTTP_ORIGIN": "http://localhost:5173"}
        body = json.dumps(initial)
        self.assertEqual(browser.put(self.url, body, **options).status_code, 403)
        token = browser.cookies["csrftoken"].value
        response = browser.put(self.url, body, HTTP_X_CSRFTOKEN=token, **options)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(browser.get(self.url).json()["projects"][0]["name"], "排期联调")
