import sys
import types

import mailer


def test_sending_logs_no_address_or_username(monkeypatch, caplog):
    class _Client:
        @classmethod
        def from_connection_string(cls, conn):
            return cls()

        def begin_send(self, message):
            return types.SimpleNamespace(result=lambda: {"status": "Succeeded"})

    fake = types.ModuleType("azure.communication.email")
    fake.EmailClient = _Client
    monkeypatch.setitem(sys.modules, "azure.communication.email", fake)
    monkeypatch.setenv("ACS_CONNECTION_STRING", "conn")
    monkeypatch.setenv("EMAIL_SENDER", "sender@example.com")
    monkeypatch.setenv("FEEDBACK_EMAIL", "owner@example.com")

    with caplog.at_level("INFO"):
        mailer.send_verification_email("alice@example.com", "https://bpad.test/verify")
        mailer.send_feedback_notification("alice", "alice@example.com", "hello")

    assert caplog.text.count("status=Succeeded") == 2
    assert "alice" not in caplog.text
