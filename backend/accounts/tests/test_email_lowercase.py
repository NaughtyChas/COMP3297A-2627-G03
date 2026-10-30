# accounts/test_email_lowercase.py
from datetime import date
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.test import TestCase


class EmailCaseInsensitiveTests(TestCase):
    def _payload(self, email):
        return dict(
            email=email,
            password="x",
            role="STAFF",
            name="Test User",
            birthday=date(2000, 1, 1),
            staff_id="S001",
            department="CS",
            year_joined=2024,
        )

    def test_duplicate_email_different_case_rejected(self):
        User = get_user_model()
        User.objects.create_user(**self._payload("A@x.com"))
        with self.assertRaises((IntegrityError, ValidationError)):
            User.objects.create_user(**self._payload("a@x.com"))