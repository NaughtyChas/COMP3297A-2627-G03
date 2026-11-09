"""Serializers for Approver-managed accounts.

Writable fields are exactly the six personal fields plus `password`. Role,
entitlements, `id` and Django administrative flags are not declared here, so
DRF ignores them if a client sends them. That is how the single-Approver rule
and the fixed 12/14-day entitlements are protected at the API boundary; the
model and database enforce them again.
"""

import copy
import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import NON_FIELD_ERRORS
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import User, validate_birthday
from .serializers import CurrentUserSerializer

ISO_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


class AccountSerializer(CurrentUserSerializer):
    """An account as shown to the Approver (same shape as the current user)"""


class StrictDateField(serializers.DateField):
    # Accepts only YYYY-MM-DD.

    def to_internal_value(self, value):
        if isinstance(value, str) and not ISO_DATE.fullmatch(value.strip()):
            self.fail("invalid", format="YYYY-MM-DD")
        return super().to_internal_value(value)


class AccountWriteSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(max_length=254)
    birthday = StrictDateField(validators=[validate_birthday])
    password = serializers.CharField(
        write_only=True,
        max_length=1024,
        trim_whitespace=False,
        style={"input_type": "password"},
    )

    class Meta:
        model = User
        fields = (
            "email",
            "name",
            "birthday",
            "staff_id",
            "department",
            "year_joined",
            "password",
        )
        # DRF would add a case-sensitive uniqueness check for email; the
        # case-insensitive one below replaces it.
        validators = []

    def validate_email(self, value):
        value = value.strip().lower()
        taken = User.objects.filter(email__iexact=value)
        if self.instance is not None:
            taken = taken.exclude(pk=self.instance.pk)
        if taken.exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        password = attrs.get("password")
        if password is not None:
            # Build the user first (without saving it) so the similarity
            # validator can compare the password with the new email, name
            # and staff ID.
            candidate = self._unsaved_user(attrs)
            try:
                validate_password(password, candidate)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        return attrs

    def _unsaved_user(self, attrs):
        profile = {key: value for key, value in attrs.items() if key != "password"}
        if self.instance is None:
            return User(role=User.Role.STAFF, **profile)
        # Existing account with the requested changes applied, not saved.
        candidate = copy.copy(self.instance)
        for key, value in profile.items():
            setattr(candidate, key, value)
        return candidate

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(role=User.Role.STAFF, **validated_data)  # create Staff only
        user.set_password(password)
        return self._save(user)

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        # Write only what this request changes. The instance was read before
        # validation, and hashing a password takes long enough for another edit
        # to land, so saving the whole row could undo that edit.
        changed = list(validated_data)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        if password is not None:
            instance.set_password(password)
            changed.append("password")
        user = self._save(instance, update_fields=changed)
        user.refresh_from_db()
        return user

    def _save(self, user, **save_options):
        try:
            with transaction.atomic():
                user.save(**save_options)  # runs the model's full_clean() and constraints
        except DjangoValidationError as exc:
            raise self._api_error(exc) from exc
        except IntegrityError as exc:
            raise serializers.ValidationError(
                {"non_field_errors": ["This change conflicts with another account."]}
            ) from exc
        return user

    @staticmethod
    def _api_error(exc):
        # Turn Django's ValidationError into the contract's field-level errors.
        if hasattr(exc, "error_dict"):
            detail = {
                ("non_field_errors" if key == NON_FIELD_ERRORS else key): messages
                for key, messages in exc.message_dict.items()
            }
        else:
            detail = {"non_field_errors": exc.messages}
        return serializers.ValidationError(detail)
