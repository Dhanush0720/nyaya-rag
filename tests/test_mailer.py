"""Choosing how to send email, and the request made to Brevo. Nothing is really sent."""
from types import SimpleNamespace

import pytest

from backend.mailer import BrevoMailer, SmtpMailer, make_mailer


def settings(**kw):
    base = dict(smtp_host="", smtp_port=587, smtp_user="", smtp_password="", smtp_from="", brevo_api_key="")
    return SimpleNamespace(**{**base, **kw})


class FakeSession:
    def __init__(self, status):
        self.status, self.calls = status, []

    def post(self, url, **kw):
        self.calls.append((url, kw))
        return SimpleNamespace(status_code=self.status, text="sender not verified")


def test_mailer_choice():
    assert make_mailer(settings()) is None
    assert make_mailer(settings(brevo_api_key="k")) is None  # no sender address
    assert isinstance(make_mailer(settings(smtp_host="h", smtp_user="a@b.c")), SmtpMailer)
    assert isinstance(make_mailer(settings(smtp_host="h", smtp_user="a@b.c", brevo_api_key="k")), BrevoMailer)


def test_brevo_request_and_failure():
    ok = FakeSession(201)
    BrevoMailer("key", "from@example.com", ok).send("to@example.com", "Hi", "Code 123456")
    url, kw = ok.calls[0]
    assert url.startswith("https://") and kw["headers"]["api-key"] == "key"
    assert kw["json"]["to"] == [{"email": "to@example.com"}] and "123456" in kw["json"]["textContent"]
    with pytest.raises(RuntimeError, match="not verified"):
        BrevoMailer("key", "from@example.com", FakeSession(400)).send("to@example.com", "Hi", "x")
