import json
from datetime import datetime, timedelta

import azure.functions as func
import pytest

import account_ops
import auth
import function_app as fa
from blobstore import InMemoryBlobStore, _own_paths
from models import Feedback, ImageRecord, Note
from ratelimit import RateLimiter
from repository import (
    InMemoryFeedbackRepository, InMemoryImagesRepository, InMemoryNotesRepository,
    InMemoryUsersRepository,
)
from testing_helpers import make_user, sign_in


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(fa, "users_repo", InMemoryUsersRepository())
    monkeypatch.setattr(fa, "notes_repo", InMemoryNotesRepository())
    monkeypatch.setattr(fa, "images_repo", InMemoryImagesRepository())
    monkeypatch.setattr(fa, "feedback_repo", InMemoryFeedbackRepository())
    monkeypatch.setattr(fa, "blob_store", InMemoryBlobStore())
    monkeypatch.setattr(fa, "_auth_limiter", RateLimiter(max_calls=1000, window_seconds=60))


def _post(handler, body, token=None):
    return handler(func.HttpRequest(
        method="POST", url="/api/x", headers={"X-Auth-Token": token} if token else {},
        body=json.dumps(body).encode(),
    ))


def _get_notes(token):
    return fa.get_notes(func.HttpRequest(
        method="GET", url="/api/notes", headers={"X-Auth-Token": token}, body=b""))


def _account(name, notes=3):
    email = f"{name.replace('/', '-')}@example.com"
    token = sign_in(name, email=email)
    fa.users_repo.reserve_email(email, name)
    for i in range(notes):
        note = Note(user_id=name, iv="iv", ct="ct")
        fa.notes_repo.save_note(note)
        image = f"{name}-{i}".replace("/", "-")
        fa.images_repo.create_image(ImageRecord(
            id=image, user_id=name, note_id=note.id, blob_path=f"{name}/{image}",
            content_type="image/webp", size_bytes=1))
        fa.blob_store.issued.append(f"{name}/{image}")
    fa.feedback_repo.add_feedback(Feedback(user_id=name, message="hi"))
    return token


def _left(name):
    return (
        len(fa.notes_repo.list_note_ids(name)), len(fa.images_repo.list_image_ids(name)),
        len(fa.blob_store.list_paths(name)), fa.users_repo.get_user(name) is not None,
        fa.users_repo.email_exists(f"{name.replace('/', '-')}@example.com"),
    )


NOTHING = (0, 0, 0, False, False)
UNTOUCHED = (3, 3, 3, True, True)


def _delete(token, password="pw"):
    return _post(fa.delete_account, {"authVerifier": password}, token)


def test_deletes_everything_but_feedback_and_nobody_else():
    token = _account("a")
    _account("a/b")
    fa.blob_store.issued.append("a/orphan-without-metadata")

    res = _delete(token)

    assert res.status_code == 200 and json.loads(res.get_body()) == {"done": True}
    assert _left("a") == NOTHING
    assert _left("a/b") == UNTOUCHED
    assert [f.user_id for f in fa.feedback_repo.items] == ["a", "a/b"]


def test_wrong_password_deletes_nothing():
    token = _account("a")
    assert _delete(token, "nope").status_code == 403
    assert _left("a") == UNTOUCHED
    assert _get_notes(token).status_code == 200


def test_needs_a_session():
    _account("a")
    assert _delete(None).status_code == 401
    assert _left("a") == UNTOUCHED


def test_runs_in_slices_and_locks_the_account_meanwhile():
    token = _account("a")
    ticks = iter(range(1000))
    run = lambda: account_ops.delete_account(
        fa.users_repo, fa.notes_repo, fa.images_repo, fa.blob_store,
        fa.users_repo.get_user("a"), budget_seconds=3, clock=lambda: next(ticks))

    assert run() is False
    user = fa.users_repo.get_user("a")
    assert user.deleting and user.wrapped_data_key_pw.ct == "" and user.wrapped_data_key_rec.ct == ""
    assert _get_notes(token).status_code == 401
    assert _post(fa.recover, {
        "username": "a", "recAuthVerifier": "rec", "newSalt": "x", "newAuthVerifier": "x",
        "newWrappedDataKeyPw": {"iv": "i", "ct": "c"}}).status_code == 410

    slices = 1
    while not run():
        slices += 1
        assert slices < 50
    assert slices > 1
    assert _left("a") == NOTHING


@pytest.mark.parametrize("repo,method", [
    ("blob_store", "delete_strict"), ("images_repo", "delete_image"),
    ("notes_repo", "delete_note"), ("users_repo", "release_email_of"),
    ("users_repo", "delete_user"),
])
def test_a_failure_is_not_reported_as_done_and_login_finishes(monkeypatch, repo, method):
    token = _account("a")

    def boom(*args):
        raise RuntimeError("storage is down")

    with monkeypatch.context() as m:
        m.setattr(getattr(fa, repo), method, boom)
        with pytest.raises(RuntimeError):
            _delete(token)
    assert fa.users_repo.get_user("a").deleting

    assert _post(fa.login, {"username": "a", "authVerifier": "nope"}).status_code == 401
    assert fa.users_repo.get_user("a") is not None
    res = _post(fa.login, {"username": "a", "authVerifier": "pw"})
    assert res.status_code == 410 and json.loads(res.get_body())["done"] is True
    assert _left("a") == NOTHING


def test_old_token_is_useless_even_after_the_name_is_taken_again():
    token = _account("a")
    _delete(token)
    assert _get_notes(token).status_code == 401

    fa.users_repo.add_user(make_user("a", created_at=datetime.utcnow() + timedelta(seconds=5)))
    assert _get_notes(token).status_code == 401
    assert _delete(token).status_code == 401


def test_a_token_issued_at_registration_works():
    assert _get_notes(sign_in("new")).status_code == 200


def test_email_now_owned_by_someone_else_is_kept():
    fa.users_repo.reserve_email("x@example.com", "other")
    fa.users_repo.release_email_of("x@example.com", "a")
    assert fa.users_repo.email_exists("x@example.com")


def test_saving_does_not_bring_a_deleted_user_back():
    user = make_user("a")
    fa.users_repo.add_user(user)
    fa.users_repo.delete_user("a")
    fa.users_repo.save_user(user)
    assert fa.users_repo.get_user("a") is None


def test_own_paths_skips_users_whose_name_starts_the_same():
    assert _own_paths("a", ["a/1", "a/b/2", "ab/3"]) == ["a/1"]


def test_azure_strict_delete_ignores_only_a_missing_blob(monkeypatch):
    from azure.core.exceptions import HttpResponseError, ResourceNotFoundError
    from blobstore import AzureBlobStore

    class Client:
        error = None

        def get_blob_client(self, *a):
            return self

        def delete_blob(self, **kw):
            raise self.error

    client = Client()
    store = AzureBlobStore("cs")
    monkeypatch.setattr(store, "_svc", lambda: client)
    client.error = ResourceNotFoundError("gone")
    store.delete_strict("a/1")
    client.error = HttpResponseError("busy")
    with pytest.raises(HttpResponseError):
        store.delete_strict("a/1")
