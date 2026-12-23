"""Shared test helpers (not shipped code paths)."""
import auth
import function_app as fa
from models import Encrypted, User


def make_user(username: str, **kw) -> User:
    enc = Encrypted(iv="i", ct="c")
    defaults = dict(
        username=username, salt="s", recovery_salt="rs",
        auth_hash=auth.hash_verifier("pw"), rec_auth_hash=auth.hash_verifier("rec"),
        wrapped_data_key_pw=enc, wrapped_data_key_rec=enc,
    )
    defaults.update(kw)
    return User(**defaults)


def sign_in(username: str, **kw) -> str:
    """Register the user when missing and return a session token."""
    fa.users_repo.add_user(make_user(username, **kw))
    return auth.create_token(username)
