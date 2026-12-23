import json
from datetime import datetime, timedelta, timezone

import azure.functions as func
import pytest

import function_app as fa
import pow
from ratelimit import RateLimiter
from repository import InMemoryUsersRepository
from signup_stats import render, summarize
from testing_helpers import sign_in

NOW = datetime(2027, 2, 1, tzinfo=timezone.utc)


def _user(name, days_ago, source=None, **kw):
    # Stored the way pydantic dumps a naive UTC datetime: no offset.
    joined = (NOW - timedelta(days=days_ago)).replace(tzinfo=None)
    return {"username": name, "created_at": joined.isoformat(), "source": source, **kw}


def _note(user, day, edited_day=None, **kw):
    """A note created `day` days after its owner signed up."""
    joined = datetime.fromisoformat(user["created_at"])
    at = lambda d: (joined + timedelta(days=d, seconds=5)).isoformat()
    return {"user_id": user["username"], "created_at": at(day),
            "updated_at": at(day if edited_day is None else edited_day), **kw}


def _row(user, *notes):
    return summarize([user], notes, NOW)[user["source"] or "(none)"]


def test_welcome_note_alone_is_not_writing():
    u = _user("a", 20, "ads1")
    assert _row(u, _note(u, 0)) == {
        "signups": 1, "verified": 0, "wrote": 0, "mature": 1, "returned": 0}


def test_second_note_or_an_edit_is_writing():
    u = _user("a", 1)
    assert _row(u, _note(u, 0), _note(u, 0.01))["wrote"] == 1
    assert _row(u, _note(u, 0, edited_day=0.5))["wrote"] == 1


def test_return_starts_at_seven_days():
    u = _user("a", 20)
    assert _row(u, _note(u, 0), _note(u, 6.9))["returned"] == 0
    assert _row(u, _note(u, 0), _note(u, 7))["returned"] == 1
    assert _row(u, _note(u, 0, edited_day=8))["returned"] == 1


def test_accounts_younger_than_two_weeks_are_not_judged():
    u = _user("a", 13)
    row = _row(u, _note(u, 0), _note(u, 8))
    assert (row["mature"], row["returned"]) == (0, 0)


def test_importing_old_notes_is_not_a_return():
    u = _user("a", 20)
    assert _row(u, _note(u, 0), _note(u, -300))["returned"] == 0


def test_notes_without_updated_at_and_with_an_offset():
    u = _user("a", 20)
    old = _note(u, 0)
    del old["updated_at"]
    assert _row(u, old)["wrote"] == 0
    zulu = {"user_id": "a", "created_at": "2027-01-25T10:00:00Z", "updated_at": None}
    assert _row(u, old, zulu)["returned"] == 1


def test_groups_by_source_and_filters_by_date():
    users = [_user("a", 3, "ads1", email_verified=True), _user("b", 3, "ads1"),
             _user("c", 3), _user("d", 90)]
    table = summarize(users, [], NOW, since=NOW - timedelta(days=30))
    assert {k: v["signups"] for k, v in table.items()} == {"ads1": 2, "(none)": 1}
    assert table["ads1"]["verified"] == 1
    assert "ads1" in render(table)


@pytest.mark.parametrize("sent,stored", [
    ("ads1", "ads1"), (None, None), ("", None), ("Ads 1", None), ("a" * 17, None),
    ("ads1\n", None), (7, None), ({"x": 1}, None),
])
def test_register_stores_only_a_valid_source(monkeypatch, sent, stored):
    monkeypatch.setattr(fa, "users_repo", InMemoryUsersRepository())
    monkeypatch.setattr(fa, "_auth_limiter", RateLimiter(max_calls=99, window_seconds=60))
    monkeypatch.setattr(pow, "verify_solution", lambda *a: True)
    enc = {"iv": "i", "ct": "c"}
    body = {"username": "ann", "email": "ann@example.com", "salt": "s", "recoverySalt": "r",
            "authVerifier": "v", "recAuthVerifier": "w", "wrappedDataKeyPw": enc,
            "wrappedDataKeyRec": enc, "powChallenge": "c", "powNonce": "n", "source": sent}
    res = fa.register(func.HttpRequest(
        method="POST", url="/api/auth/register", body=json.dumps(body).encode()))
    assert res.status_code == 201
    assert fa.users_repo.get_user("ann").source == stored


def test_source_is_not_returned_to_the_client(monkeypatch):
    monkeypatch.setattr(fa, "users_repo", InMemoryUsersRepository())
    token = sign_in("ann", source="ads1")
    res = fa.me(func.HttpRequest(
        method="GET", url="/api/auth/me", headers={"X-Auth-Token": token}, body=b""))
    assert res.status_code == 200 and b"ads1" not in res.get_body()
