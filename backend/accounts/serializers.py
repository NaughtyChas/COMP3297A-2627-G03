from rest_framework import serializers

from .models import User


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(max_length=254)
    password = serializers.CharField(
        max_length=1024, trim_whitespace=False, write_only=True
    )


class CurrentUserSerializer(serializers.ModelSerializer):
    """The signed-in user's identity, profile and fixed entitlements.

    The field list is explicit on purpose: never expose the password hash,
    session data or Django administrative flags (api_contract.md).
    """

    class Meta:
        model = User
        fields = (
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
        )
        read_only_fields = fields