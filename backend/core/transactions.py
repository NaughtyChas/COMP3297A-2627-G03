"""Shared boundary for business writes; SQLite starts it with BEGIN IMMEDIATE."""

from contextlib import contextmanager

from django.db import transaction


@contextmanager
def business_write():
    """Check current state and mutate within one outermost, short write transaction.

    Do not call inside another atomic block. Exceptions roll the whole operation
    back. Database-busy errors are translated at the API boundary, without replay.
    """
    with transaction.atomic(durable=True):
        yield
