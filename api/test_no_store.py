"""API responses must not be kept in the browser's HTTP cache."""
import azure.functions as func

import function_app


def test_responses_are_not_cacheable():
    req = func.HttpRequest(method="GET", url="/api/auth/me", headers={}, body=b"")
    res = function_app.me.build().get_user_function()(req)
    assert res.status_code == 401
    assert res.headers["Cache-Control"] == "no-store"
