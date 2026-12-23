"""Permanent account deletion over the repositories + blob store.

A request on Static Web Apps may take at most 45 s and there are no background
jobs, so the work is cut into slices: delete_account() stops when its time
budget runs out and is simply called again. Every step can be repeated.
"""
import time

from models import Encrypted, User

_BUDGET_SECONDS = 20


def _mark_deleting(users_repo, user: User) -> None:
    """The point of no return: without the wrapped keys the notes left on the
    server cannot be decrypted by anyone, even if a later step never finishes."""
    user.deleting = True
    user.wrapped_data_key_pw = Encrypted(iv="", ct="")
    user.wrapped_data_key_rec = Encrypted(iv="", ct="")
    users_repo.save_user(user)


def delete_account(
    users_repo, notes_repo, images_repo, blob_store, user: User,
    budget_seconds: float = _BUDGET_SECONDS, clock=time.monotonic,
) -> bool:
    """Delete one slice of the account. True once nothing is left.

    Feedback is kept on purpose; the UI says so before the user confirms.
    """
    deadline = clock() + budget_seconds
    name = user.username
    if not user.deleting:
        _mark_deleting(users_repo, user)

    # Blobs go before their metadata, and are listed from the store itself, so
    # files an earlier best-effort delete left behind are found too.
    steps = (
        (blob_store.list_paths, blob_store.delete_strict),
        (images_repo.list_image_ids, lambda i: images_repo.delete_image(name, i)),
        (notes_repo.list_note_ids, lambda i: notes_repo.delete_note(name, i)),
    )
    for list_ids, delete in steps:
        for item in list_ids(name):
            if clock() >= deadline:
                return False
            delete(item)

    if user.email:
        users_repo.release_email_of(user.email, name)
    # Last: until now the user can still log in to finish an interrupted run.
    users_repo.delete_user(name)
    return True
