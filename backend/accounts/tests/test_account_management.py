from datetime import timedelta

from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import ProtectedError
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.account_serializers import AccountWriteSerializer
from accounts.models import User
from .test_auth_api import LOGIN, ME, PROFILE_FIELDS, STRONG, error_code, make_user

ACCOUNTS = "/api/accounts/"
NEW_PASSWORD = "Another-Strong-Pass-7"

NEW_ACCOUNT = {
    "email": "New.Staff@Company.com",
    "name": "New Staff",
    "birthday": "1996-07-08",
    "staff_id": "S100",
    "department": "Finance",
    "year_joined": 2025,
    "password": NEW_PASSWORD,
}


def detail(pk):
    return f"{ACCOUNTS}{pk}/"


class AccountApiTestCase(TestCase):
    def setUp(self):
        cache.clear()  # keeps the login throttle from leaking between tests
        self.addCleanup(cache.clear)
        self.approver = make_user("boss@company.com", role=User.Role.APPROVER, staff_id="A001")
        self.staff = make_user("staff@company.com")
        self.approver_client = APIClient()
        self.approver_client.force_login(self.approver)
        self.staff_client = APIClient()
        self.staff_client.force_login(self.staff)

    def assertValidationError(self, response, *fields):
        self.assertEqual(response.status_code, 400)
        self.assertEqual(error_code(response), "validation_error")
        for field in fields:
            self.assertIn(field, response.json()["error"]["fields"])


class AccountAccessTests(AccountApiTestCase):
    def test_approver_lists_every_account(self):
        response = self.approver_client.get(ACCOUNTS)
        self.assertEqual(response.status_code, 200)
        items = response.json()["data"]["items"]
        self.assertEqual(
            {item["email"] for item in items}, {"boss@company.com", "staff@company.com"}
        )
        for item in items:
            self.assertEqual(set(item), PROFILE_FIELDS)
        self.assertEqual(response["Cache-Control"], "no-store")
        self.assertNotIn(self.staff.password, response.content.decode())

    def test_approver_can_read_one_account(self):
        response = self.approver_client.get(detail(self.staff.pk))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["id"], self.staff.pk)

    def test_unknown_account_is_not_found(self):
        for method in (self.approver_client.get, self.approver_client.patch):
            with self.subTest(method=method.__name__):
                response = method(detail(999999))
                self.assertEqual(response.status_code, 404)
                self.assertEqual(error_code(response), "not_found")

    def test_staff_are_denied_everything(self):
        calls = (
            lambda: self.staff_client.get(ACCOUNTS),
            lambda: self.staff_client.post(ACCOUNTS, NEW_ACCOUNT, format="json"),
            lambda: self.staff_client.get(detail(self.approver.pk)),
            lambda: self.staff_client.patch(detail(self.staff.pk), {"name": "X"}, format="json"),
        )
        for call in calls:
            response = call()
            self.assertEqual(response.status_code, 403)
            self.assertEqual(error_code(response), "permission_denied")
        self.assertEqual(User.objects.count(), 2)
        self.staff.refresh_from_db()
        self.assertNotEqual(self.staff.name, "X")

    def test_anonymous_requests_are_not_authenticated(self):
        for response in (APIClient().get(ACCOUNTS), APIClient().post(ACCOUNTS, {}, format="json")):
            self.assertEqual(response.status_code, 403)
            self.assertEqual(error_code(response), "not_authenticated")

    def test_writes_require_a_csrf_token(self):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.approver)
        response = client.post(ACCOUNTS, NEW_ACCOUNT, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(error_code(response), "csrf_failed")

    def test_put_and_delete_do_not_exist(self):
        url = detail(self.staff.pk)
        self.assertEqual(self.approver_client.put(url, {}, format="json").status_code, 405)
        self.assertEqual(self.approver_client.delete(url).status_code, 405)
        self.assertTrue(User.objects.filter(pk=self.staff.pk).exists())


class AccountCreateTests(AccountApiTestCase):
    def test_approver_creates_a_staff_account(self):
        response = self.approver_client.post(ACCOUNTS, NEW_ACCOUNT, format="json")
        self.assertEqual(response.status_code, 201)
        data = response.json()["data"]
        self.assertEqual(set(data), PROFILE_FIELDS)
        self.assertEqual(data["email"], "new.staff@company.com")
        self.assertEqual(data["role"], "STAFF")
        self.assertEqual((data["annual_leave_quota"], data["sick_leave_quota"]), (12, 14))
        user = User.objects.get(pk=data["id"])
        self.assertNotEqual(user.password, NEW_PASSWORD)
        self.assertTrue(user.check_password(NEW_PASSWORD))

    def test_new_staff_member_can_sign_in(self):
        self.approver_client.post(ACCOUNTS, NEW_ACCOUNT, format="json")
        response = APIClient().post(
            LOGIN,
            {"email": "new.staff@company.com", "password": NEW_PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 200)

    def test_role_entitlements_and_admin_flags_in_the_request_are_ignored(self):
        payload = {
            **NEW_ACCOUNT,
            "role": "APPROVER",
            "annual_leave_quota": 99,
            "sick_leave_quota": 1,
            "id": 999,
            "is_staff": True,
            "is_superuser": True,
        }
        response = self.approver_client.post(ACCOUNTS, payload, format="json")
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(email="new.staff@company.com")
        self.assertEqual(user.role, User.Role.STAFF)
        self.assertEqual((user.annual_leave_quota, user.sick_leave_quota), (12, 14))
        self.assertNotEqual(user.pk, 999)
        self.assertFalse(user.is_staff or user.is_superuser)
        self.assertEqual(User.objects.filter(role=User.Role.APPROVER).count(), 1)

    def test_every_field_is_mandatory(self):
        response = self.approver_client.post(ACCOUNTS, {}, format="json")
        self.assertValidationError(
            response,
            "email",
            "name",
            "birthday",
            "staff_id",
            "department",
            "year_joined",
            "password",
        )
        for field in NEW_ACCOUNT:
            with self.subTest(missing=field):
                payload = {k: v for k, v in NEW_ACCOUNT.items() if k != field}
                self.assertValidationError(
                    self.approver_client.post(ACCOUNTS, payload, format="json"), field
                )
        self.assertEqual(User.objects.count(), 2)

    def test_duplicate_email_is_rejected_ignoring_case(self):
        payload = {**NEW_ACCOUNT, "email": "STAFF@company.COM"}
        self.assertValidationError(
            self.approver_client.post(ACCOUNTS, payload, format="json"), "email"
        )
        self.assertEqual(User.objects.count(), 2)

    def test_invalid_email_is_rejected(self):
        payload = {**NEW_ACCOUNT, "email": "not-an-email"}
        self.assertValidationError(
            self.approver_client.post(ACCOUNTS, payload, format="json"), "email"
        )

    def test_weak_password_is_rejected(self):
        payload = {**NEW_ACCOUNT, "password": "12345678"}
        self.assertValidationError(
            self.approver_client.post(ACCOUNTS, payload, format="json"), "password"
        )
        self.assertEqual(User.objects.count(), 2)

    def test_password_similar_to_the_new_email_is_rejected(self):
        payload = {**NEW_ACCOUNT, "email": "newstaff@company.com", "password": "newstaff1234"}
        self.assertValidationError(
            self.approver_client.post(ACCOUNTS, payload, format="json"), "password"
        )

    def test_dates_must_be_strict_iso_and_plausible(self):
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        for value in ("19960708", "1996-7-8", "1996-07-08T00:00:00", "not a date", tomorrow):
            with self.subTest(birthday=value):
                payload = {**NEW_ACCOUNT, "birthday": value}
                self.assertValidationError(
                    self.approver_client.post(ACCOUNTS, payload, format="json"), "birthday"
                )
        for year in (0, 1899, timezone.localdate().year + 1, 3000):
            with self.subTest(year_joined=year):
                payload = {**NEW_ACCOUNT, "year_joined": year}
                self.assertValidationError(
                    self.approver_client.post(ACCOUNTS, payload, format="json"), "year_joined"
                )


class AccountUpdateTests(AccountApiTestCase):
    def patch(self, user, payload):
        return self.approver_client.patch(detail(user.pk), payload, format="json")

    def test_patch_changes_details_but_not_identity_role_or_entitlements(self):
        response = self.patch(
            self.staff,
            {
                "name": "Renamed",
                "department": "Legal",
                "role": "APPROVER",
                "annual_leave_quota": 99,
                "sick_leave_quota": 1,
                "id": 12345,
            },
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(data["id"], self.staff.pk)
        self.assertEqual((data["name"], data["department"], data["role"]), ("Renamed", "Legal", "STAFF"))
        self.staff.refresh_from_db()
        self.assertEqual((self.staff.annual_leave_quota, self.staff.sick_leave_quota), (12, 14))
        self.assertEqual(User.objects.filter(role=User.Role.APPROVER).count(), 1)

    def test_changing_email_keeps_the_same_account(self):
        response = self.patch(self.staff, {"email": "Renamed@Company.com"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(User.objects.get(pk=self.staff.pk).email, "renamed@company.com")

    def test_email_cannot_collide_with_another_account(self):
        self.assertValidationError(self.patch(self.staff, {"email": "BOSS@company.com"}), "email")
        self.staff.refresh_from_db()
        self.assertEqual(self.staff.email, "staff@company.com")

    def test_resubmitting_own_email_in_other_case_is_allowed(self):
        self.assertEqual(self.patch(self.staff, {"email": "STAFF@Company.com"}).status_code, 200)

    def test_mandatory_fields_cannot_be_blanked(self):
        for payload in ({"name": ""}, {"staff_id": ""}, {"birthday": None}, {"year_joined": None}):
            with self.subTest(payload=payload):
                self.assertValidationError(self.patch(self.staff, payload), *payload)

    def test_empty_patch_changes_nothing(self):
        self.assertEqual(self.patch(self.staff, {}).status_code, 200)

    def test_new_password_replaces_the_old_one(self):
        response = self.patch(self.staff, {"password": NEW_PASSWORD})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("password", response.json()["data"])
        self.staff.refresh_from_db()
        self.assertTrue(self.staff.check_password(NEW_PASSWORD))
        self.assertFalse(self.staff.check_password(STRONG))

    def test_weak_password_is_rejected_and_old_one_kept(self):
        self.assertValidationError(self.patch(self.staff, {"password": "12345678"}), "password")
        self.staff.refresh_from_db()
        self.assertTrue(self.staff.check_password(STRONG))

    def test_password_is_checked_against_the_updated_details(self):
        # Fine next to the current email (staff@company.com), too similar to
        # the new one, so this only fails if validation sees the new email.
        payload = {"email": "newstaff@company.com", "password": "newstaff1234"}
        self.assertValidationError(self.patch(self.staff, payload), "password")
        self.staff.refresh_from_db()
        self.assertEqual(self.staff.email, "staff@company.com")

    def test_changing_someone_elses_password_ends_their_sessions(self):
        self.assertEqual(self.staff_client.get(ME).status_code, 200)
        self.patch(self.staff, {"password": NEW_PASSWORD})
        self.assertEqual(self.staff_client.get(ME).status_code, 403)

    def test_approver_edits_their_own_details_and_stays_signed_in(self):
        response = self.patch(
            self.approver,
            {"name": "Boss Renamed", "email": "boss.new@company.com", "password": NEW_PASSWORD},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["role"], "APPROVER")
        me = self.approver_client.get(ME)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["data"]["email"], "boss.new@company.com")
        signed_in = APIClient().post(
            LOGIN,
            {"email": "boss.new@company.com", "password": NEW_PASSWORD},
            format="json",
        )
        self.assertEqual(signed_in.status_code, 200)

    def test_approver_cannot_change_their_own_role(self):
        response = self.patch(self.approver, {"role": "STAFF"})
        self.assertEqual(response.status_code, 200)
        self.approver.refresh_from_db()
        self.assertEqual(self.approver.role, User.Role.APPROVER)


class ConcurrentAccountEditTests(AccountApiTestCase):
    """Another edit commits after this request read the account and before it saves."""

    def edit_with_interleaved_write(self, data, **other_edit):
        serializer = AccountWriteSerializer(
            User.objects.get(pk=self.staff.pk), data=data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        User.objects.filter(pk=self.staff.pk).update(**other_edit)
        return serializer.save()

    def test_two_edits_of_different_fields_both_survive(self):
        saved = self.edit_with_interleaved_write({"department": "Finance"}, name="Renamed")
        stored = User.objects.get(pk=self.staff.pk)
        self.assertEqual((stored.department, stored.name), ("Finance", "Renamed"))
        # The response describes what is stored, including the other edit.
        self.assertEqual((saved.department, saved.name), ("Finance", "Renamed"))

    def test_a_password_change_does_not_undo_a_profile_edit(self):
        self.edit_with_interleaved_write({"password": NEW_PASSWORD}, department="Finance")
        stored = User.objects.get(pk=self.staff.pk)
        self.assertEqual(stored.department, "Finance")
        self.assertTrue(stored.check_password(NEW_PASSWORD))

    def test_a_profile_edit_does_not_undo_a_password_change(self):
        replacement = User.objects.get(pk=self.staff.pk)
        replacement.set_password(NEW_PASSWORD)
        self.edit_with_interleaved_write({"department": "Finance"}, password=replacement.password)
        stored = User.objects.get(pk=self.staff.pk)
        self.assertEqual(stored.department, "Finance")
        self.assertTrue(stored.check_password(NEW_PASSWORD))

    def test_an_empty_patch_changes_nothing(self):
        before = User.objects.get(pk=self.staff.pk)
        response = self.approver_client.patch(detail(self.staff.pk), {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(User.objects.get(pk=self.staff.pk).password, before.password)


class SingleApproverGuardTests(TestCase):
    """There must be exactly one Approver at all times (model level)."""

    def setUp(self):
        self.approver = make_user("boss@company.com", role=User.Role.APPROVER)
        self.staff = make_user("staff@company.com")

    def test_approver_cannot_be_demoted(self):
        self.approver.role = User.Role.STAFF
        with self.assertRaises(ValidationError):
            self.approver.save()
        self.approver.refresh_from_db()
        self.assertEqual(self.approver.role, User.Role.APPROVER)

    def test_approver_cannot_be_deactivated(self):
        self.approver.is_active = False
        with self.assertRaises(ValidationError):
            self.approver.save()
        self.approver.refresh_from_db()
        self.assertTrue(self.approver.is_active)

    def test_approver_cannot_be_deleted(self):
        with transaction.atomic():
            with self.assertRaises(ProtectedError):
                self.approver.delete()
        with transaction.atomic():
            with self.assertRaises(ProtectedError):
                User.objects.filter(role=User.Role.APPROVER).delete()
        self.assertTrue(User.objects.filter(pk=self.approver.pk).exists())

    def test_staff_can_still_be_deleted_and_deactivated(self):
        self.staff.is_active = False
        self.staff.save()
        self.staff.delete()
        self.assertFalse(User.objects.filter(pk=self.staff.pk).exists())

    def test_staff_cannot_be_promoted_while_an_approver_exists(self):
        self.staff.role = User.Role.APPROVER
        with self.assertRaises(ValidationError):
            self.staff.save()

    def test_approver_cannot_be_deleted_by_changing_role_in_memory(self):
        self.approver.role = User.Role.STAFF  # changed but never saved
        with transaction.atomic():
            with self.assertRaises(ProtectedError):
                self.approver.delete()
        self.assertTrue(
            User.objects.filter(pk=self.approver.pk, role=User.Role.APPROVER).exists()
        )
