"""The live demo data, and the memo's required flow run against it through the API."""

from datetime import date
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from leave.models import LeaveApplication

User = get_user_model()
DEMO_DAY = date(2026, 11, 11)  # Client Meeting #2


@override_settings(
    DEBUG=True, PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"]
)
class SeedLiveDemoTests(TestCase):
    def setUp(self):
        patcher = mock.patch("django.utils.timezone.localdate", return_value=DEMO_DAY)
        patcher.start()
        self.addCleanup(patcher.stop)

    def seed(self):
        output = StringIO()
        call_command("seed_live_demo", stdout=output)
        return output.getvalue()

    def as_user(self, email):
        self.client.force_login(User.objects.get(email=email))

    def send(self, method, path, body=None):
        return getattr(self.client, method)(
            f"/api/{path}", body, content_type="application/json"
        )

    def leave(self, email, start, end):
        return LeaveApplication.objects.get(
            applicant__email=email, start_date=start, end_date=end
        )

    def test_creates_the_memo_data(self):
        output = self.seed()
        self.assertEqual(User.objects.filter(role=User.Role.APPROVER).count(), 1)
        alex = User.objects.get(name="Alex")
        bianca = User.objects.get(name="Bianca")
        self.assertEqual((alex.staff_id, bianca.staff_id), ("STF-1001", "STF-1002"))
        self.assertTrue(alex.check_password("Cedar!River9-Lantern"))
        rows = set(
            LeaveApplication.objects.values_list(
                "applicant__name", "type", "start_date", "end_date", "reason", "status"
            )
        )
        self.assertEqual(
            rows,
            {
                ("Alex", "ANNUAL", date(2026, 11, 7), date(2026, 11, 8), "", "APPROVED"),
                ("Alex", "ANNUAL", date(2026, 11, 12), date(2026, 11, 14), "Family travel", "APPROVED"),
                ("Bianca", "ANNUAL", date(2026, 11, 20), date(2026, 11, 20), "Personal appointment", "PENDING"),
                ("Bianca", "SICK", date(2026, 10, 31), date(2026, 10, 31), "", "APPROVED"),
            },
        )
        self.assertIn("Cedar!River9-Lantern", output)

    def test_refuses_a_database_that_has_accounts(self):
        self.seed()
        with self.assertRaisesMessage(CommandError, "empty database"):
            self.seed()

    @override_settings(DEBUG=False)
    def test_refuses_without_debug(self):
        with self.assertRaisesMessage(CommandError, "DEBUG must be True"):
            self.seed()
        self.assertFalse(User.objects.exists())

    def test_the_required_flow_gives_the_expected_results(self):
        self.seed()

        # 1. Bianca
        self.as_user("bianca@example.com")
        self.assertEqual(self.send("get", "dashboard/").status_code, 200)
        self.assertEqual(self.send("get", "auth/me/").json()["data"]["staff_id"], "STF-1002")
        for type, start, end in (
            ("SICK", "2026-11-06", "2026-11-07"),
            ("ANNUAL", "2026-11-12", "2026-11-12"),
        ):
            response = self.send(
                "post", "leave-applications/", {"type": type, "start_date": start, "end_date": end}
            )
            self.assertEqual(response.status_code, 201, response.json())
            self.assertEqual(response.json()["data"]["status"], "PENDING")
        # 19 to 21 Nov overlaps her pending 20 Nov leave, so nothing is saved.
        response = self.send(
            "post",
            "leave-applications/",
            {"type": "ANNUAL", "start_date": "2026-11-19", "end_date": "2026-11-21"},
        )
        self.assertEqual(response.status_code, 400, response.json())
        self.assertFalse(
            LeaveApplication.objects.filter(start_date=date(2026, 11, 19)).exists()
        )

        # 2. Alex
        self.as_user("alex@example.com")
        self.assertEqual(self.send("get", "dashboard/").status_code, 200)
        travel = self.leave("alex@example.com", date(2026, 11, 12), date(2026, 11, 14))
        response = self.send("post", f"leave-applications/{travel.pk}/cancel/")
        self.assertEqual(response.status_code, 200, response.json())
        long_leave = {"type": "ANNUAL", "start_date": "2026-11-20", "end_date": "2026-11-27"}
        # Eight days needs a reason. It fits only because the cancel returned 3 days.
        self.assertEqual(self.send("post", "leave-applications/", long_leave).status_code, 400)
        response = self.send(
            "post", "leave-applications/", long_leave | {"reason": "Visiting family abroad"}
        )
        self.assertEqual(response.status_code, 201, response.json())

        # 3. Approver
        self.as_user("approver@example.com")
        response = self.send("get", "staff-leave/?date=2026-11-20")
        self.assertEqual(response.status_code, 200)
        on_20th = {
            (item["applicant_summary"]["name"], item["status"])
            for item in response.json()["data"]["items"]
        }
        self.assertEqual(on_20th, {("Bianca", "PENDING"), ("Alex", "PENDING")})

        sick = self.leave("bianca@example.com", date(2026, 11, 6), date(2026, 11, 7))
        response = self.send(
            "post",
            f"leave-applications/{sick.pk}/decision/",
            {"decision": "APPROVED", "comment": "", "reviewed_updated_at": sick.updated_at.isoformat()},
        )
        self.assertEqual(response.status_code, 200, response.json())

        trip = self.leave("alex@example.com", date(2026, 11, 20), date(2026, 11, 27))
        reject = {"decision": "REJECTED", "reviewed_updated_at": trip.updated_at.isoformat()}
        path = f"leave-applications/{trip.pk}/decision/"
        # Longer than 4 days, so the rejection needs a comment.
        self.assertEqual(self.send("post", path, reject | {"comment": ""}).status_code, 400)
        response = self.send("post", path, reject | {"comment": "Team cover is not available."})
        self.assertEqual(response.status_code, 200, response.json())

        response = self.send(
            "post",
            "accounts/",
            {
                "email": "dana@example.com",
                "name": "Dana",
                "birthday": "1998-04-01",
                "staff_id": "STF-1004",
                "department": "Sales",
                "year_joined": 2026,
                "password": "Harbour!Maple7-Kite",
            },
        )
        self.assertEqual(response.status_code, 201, response.json())

        # The state checked during Q&A.
        def statuses(name):
            return dict(
                LeaveApplication.objects.filter(applicant__name=name).values_list(
                    "start_date", "status"
                )
            )

        self.assertEqual(
            statuses("Alex"),
            {
                date(2026, 11, 7): "APPROVED",
                date(2026, 11, 12): "CANCELLED",
                date(2026, 11, 20): "REJECTED",
            },
        )
        self.assertEqual(
            statuses("Bianca"),
            {
                date(2026, 10, 31): "APPROVED",
                date(2026, 11, 6): "APPROVED",
                date(2026, 11, 12): "PENDING",
                date(2026, 11, 20): "PENDING",
            },
        )
        # Alex: 12 less the 2 approved days; the cancel and the rejection gave the rest back.
        self.as_user("alex@example.com")
        self.assertEqual(self.send("get", "dashboard/").json()["data"]["annual_leave_balance"], 10)
        # Bianca: 12 less her two pending days; sick days taken are 31 Oct, 6 and 7 Nov.
        self.as_user("bianca@example.com")
        dashboard = self.send("get", "dashboard/").json()["data"]
        self.assertEqual(
            (dashboard["annual_leave_balance"], dashboard["sick_days_taken"]), (10, 3)
        )
