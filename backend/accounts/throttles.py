import os

from rest_framework.throttling import SimpleRateThrottle


class LoginRateThrottle(SimpleRateThrottle):
    """Limit sign-in attempts per client IP (excess requests get 429).

    The key uses REMOTE_ADDR only. X-Forwarded-For is client-controlled when
    no trusted proxy sits in front of the app, so honouring it would let an
    attacker dodge the limit by changing the header. If a reverse proxy is
    added later, derive the client address from the proxy's trusted header
    instead.
    """

    scope = "login"
    rate = os.environ.get("LOGIN_THROTTLE_RATE", "10/min")

    def get_cache_key(self, request, view):
        ident = request.META.get("REMOTE_ADDR") or "unknown"
        return self.cache_format % {"scope": self.scope, "ident": ident}
