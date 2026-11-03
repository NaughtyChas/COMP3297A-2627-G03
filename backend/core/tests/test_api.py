"""Check the shared API surface that every feature builds on."""

from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.db import OperationalError
from django.test import TestCase
from rest_framework.test import APIClient

from core.errors import exception_handler


class FoundationApiTests(TestCase):
    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)

    def test_health_checks_the_real_account_table(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"data": {"status": "ok"}})
        with patch(
            "django.db.models.query.QuerySet.exists",
            side_effect=OperationalError("no such table"),
        ):
            response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["error"]["code"], "not_ready")

    def test_csrf_endpoint_issues_a_token_and_cookie(self):
        response = self.client.get("/api/csrf/")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["data"]["csrf_token"])
        self.assertIn("csrftoken", response.cookies)
        self.assertIn("no-store", response["Cache-Control"])

    def test_unknown_api_uses_the_shared_error_shape(self):
        response = self.client.get("/api/missing/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(
            response.json(),
            {
                "error": {
                    "code": "not_found",
                    "message": "The requested API endpoint does not exist.",
                    "fields": {},
                }
            },
        )

    def test_model_validation_errors_use_the_shared_error_shape(self):
        response = exception_handler(
            ValidationError({"email": "User with this Email already exists."}), {}
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.data,
            {
                "error": {
                    "code": "validation_error",
                    "message": "Check the submitted fields.",
                    "fields": {"email": ["User with this Email already exists."]},
                }
            },
        )
