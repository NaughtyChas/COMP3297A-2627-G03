import json
from datetime import date
from types import SimpleNamespace
from unittest import mock

from django.conf import settings
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from django.test import TestCase
from rest_framework.response import Response
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsApprover, IsOwner
from accounts.throttles import LoginRateThrottle

STRONG = "Correct-Horse-Battery-9"
LOGIN = "/api/auth/login/"
ME = "/api/auth/me/"
LOGOUT = "/api/auth/logout/"
CSRF = "/api/csrf/"

PROFILE_FIELDS = {
    "id",
    "email",
    "name",
    "birthday",
    "staff_id",
    "department",
    "year_joined",
    "role",
    "annual_leave_quota",
    "sick_leave_quota",
}


def make_user(email="staff@company.com", role=User.Role.STAFF, **extra):
    data = dict(
        name="Test Person",
        birthday=date(1990, 1, 2),
        staff_id="S001",
        department="Ops",
        year_joined=2020,
        role=role,
    )
    data.update(extra)
    return User.objects.create_user(email, STRONG, **data)


def error_code(response):
    return response.json()["error"]["code"]


class AuthApiTests(TestCase):
    def setUp(self):
        cache.clear()  # the login throttle keeps its counters in the cache
        self.addCleanup(cache.clear)
        self.user = make_user()
        self.client = APIClient()

    def sign_in(self, email="staff@company.com", password=STRONG, client=None, **extra):
        return (client or self.client).post(
            LOGIN, {"email": email, "password": password}, format="json", **extra
        )

    def test_login_returns_current_user_and_sets_session(self):
        response = self.sign_in()
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(set(data), PROFILE_FIELDS)
        self.assertEqual(data["id"], self.user.pk)
        self.assertEqual(data["birthday"], "1990-01-02")
        self.assertEqual(data["role"], "STAFF")
        self.assertEqual((data["annual_leave_quota"], data["sick_leave_quota"]), (12, 14))
        self.assertIn(settings.SESSION_COOKIE_NAME, response.cookies)
        self.assertEqual(response["Cache-Control"], "no-store")
        self.assertNotIn(self.user.password, response.content.decode())

    def test_login_email_is_case_insensitive(self):
        self.assertEqual(self.sign_in(email="  STAFF@Company.COM ").status_code, 200)

    def test_wrong_password_and_unknown_email_look_identical(self):
        wrong = self.sign_in(password="not-the-password")
        unknown = self.sign_in(email="nobody@company.com")
        for response in (wrong, unknown):
            self.assertEqual(response.status_code, 401)
            self.assertEqual(error_code(response), "invalid_credentials")
        self.assertEqual(wrong.json(), unknown.json())

    def test_inactive_account_cannot_sign_in(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.sign_in().status_code, 401)

    def test_missing_fields_are_a_validation_error(self):
        response = self.client.post(LOGIN, {}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(error_code(response), "validation_error")
        self.assertTrue({"email", "password"} <= set(response.json()["error"]["fields"]))

    def test_login_requires_csrf_token(self):
        client = APIClient(enforce_csrf_checks=True)
        response = self.sign_in(client=client)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "csrf_failed")

    def test_login_succeeds_with_csrf_token_and_token_rotates(self):
        client = APIClient(enforce_csrf_checks=True)
        token = client.get(CSRF).json()["data"]["csrf_token"]
        response = self.sign_in(client=client, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 200)
        # Login rotates the CSRF secret, so the token from before sign-in stops working.
        stale = client.post(LOGOUT, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(stale.status_code, 403)
        self.assertEqual(error_code(stale), "csrf_failed")
        fresh = client.get(CSRF).json()["data"]["csrf_token"]
        self.assertEqual(client.post(LOGOUT, HTTP_X_CSRFTOKEN=fresh).status_code, 204)

    def test_me_requires_sign_in(self):
        response = self.client.get(ME)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "not_authenticated")

    def test_me_returns_profile_and_is_not_cached(self):
        self.sign_in()
        response = self.client.get(ME)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["email"], "staff@company.com")
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_logout_ends_the_session(self):
        self.sign_in()
        response = self.client.post(LOGOUT)
        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.content, b"")
        self.assertEqual(response.cookies[settings.SESSION_COOKIE_NAME]["max-age"], 0)
        self.assertEqual(self.client.get(ME).status_code, 403)

    def test_logout_when_already_signed_out_is_204(self):
        self.assertEqual(self.client.post(LOGOUT).status_code, 204)

    def test_logout_requires_csrf_token(self):
        client = APIClient(enforce_csrf_checks=True)
        response = client.post(LOGOUT)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "csrf_failed")

    def test_login_attempts_are_throttled_per_ip(self):
        with mock.patch.object(LoginRateThrottle, "rate", "3/min"):
            for _ in range(3):
                self.assertEqual(self.sign_in(password="nope").status_code, 401)
            response = self.sign_in()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(error_code(response), "throttled")
        self.assertTrue(response.headers.get("Retry-After"))

    def test_spoofed_forwarded_for_does_not_bypass_throttle(self):
        with mock.patch.object(LoginRateThrottle, "rate", "2/min"):
            for i in range(2):
                self.sign_in(password="nope", HTTP_X_FORWARDED_FOR=f"10.0.0.{i}")
            response = self.sign_in(HTTP_X_FORWARDED_FOR="10.9.9.9")
        self.assertEqual(response.status_code, 429)


class ApproverOnlyView(APIView):
    permission_classes = [IsApprover]

    def get(self, request):
        return Response({"data": "ok"})


class PermissionTests(TestCase):
    def setUp(self):
        self.staff = make_user("staff@company.com")
        self.approver = make_user("boss@company.com", role=User.Role.APPROVER)

    def call_approver_view(self, user=None):
        request = APIRequestFactory().get("/")
        if user is not None:
            force_authenticate(request, user=user)
        response = ApproverOnlyView.as_view()(request)
        response.render()
        return response, json.loads(response.content)

    def test_approver_only_allows_the_approver(self):
        response, _ = self.call_approver_view(self.approver)
        self.assertEqual(response.status_code, 200)

    def test_approver_only_denies_staff_as_permission_denied(self):
        response, body = self.call_approver_view(self.staff)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(body["error"]["code"], "permission_denied")

    def test_approver_only_denies_anonymous_as_not_authenticated(self):
        response, body = self.call_approver_view()
        self.assertEqual(response.status_code, 403)
        self.assertEqual(body["error"]["code"], "not_authenticated")

    def test_is_approver_unit(self):
        perm = IsApprover()
        self.assertTrue(perm.has_permission(SimpleNamespace(user=self.approver), None))
        self.assertFalse(perm.has_permission(SimpleNamespace(user=self.staff), None))
        self.assertFalse(perm.has_permission(SimpleNamespace(user=AnonymousUser()), None))

    def test_is_owner_compares_the_owner_foreign_key(self):
        perm = IsOwner()
        view = SimpleNamespace(owner_field="applicant")
        mine = SimpleNamespace(applicant_id=self.staff.pk)
        theirs = SimpleNamespace(applicant_id=self.approver.pk)
        request = SimpleNamespace(user=self.staff)
        self.assertTrue(perm.has_object_permission(request, view, mine))
        self.assertFalse(perm.has_object_permission(request, view, theirs))

    def test_approver_does_not_own_other_peoples_records(self):
        perm = IsOwner()
        theirs = SimpleNamespace(applicant_id=self.staff.pk)
        request = SimpleNamespace(user=self.approver)
        self.assertFalse(perm.has_object_permission(request, SimpleNamespace(), theirs))
