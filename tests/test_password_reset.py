"""Forgotten-password flow, offline: in-memory storage and a fake mailer."""
import re

import pytest

from backend import password_reset as pr
from backend.repo import MemoryRepo
from backend.security import hash_password, make_token, verify_password

SECRET = "s" * 40
EMAIL = "reset@example.com"


class FakeMailer:
    def __init__(self):
        self.sent = []

    def send(self, to, subject, body):
        self.sent.append((to, re.search(r"\b\d{6}\b", body).group()))


@pytest.fixture
def env(monkeypatch):
    repo, mailer, clock = MemoryRepo(), FakeMailer(), [1_000_000.0]
    monkeypatch.setattr(pr.time, "time", lambda: clock[0])
    user = repo.create_user("R", EMAIL, hash_password("old-password"))
    return repo, mailer, clock, user


def wrong(code):
    return "000000" if code != "000000" else "111111"


def test_code_resets_password_once_and_is_not_stored_in_plain(env):
    repo, mailer, _, user = env
    pr.send_code(repo, mailer, EMAIL, SECRET)
    to, code = mailer.sent[0]
    assert to == EMAIL and code not in str(repo.resets)
    assert pr.reset_password(repo, EMAIL, code, "new-password", SECRET)
    assert verify_password("new-password", repo.get_user(user["id"])["pw_hash"])
    assert not pr.reset_password(repo, EMAIL, code, "third-password", SECRET)


def test_code_expires(env):
    repo, mailer, clock, _ = env
    pr.send_code(repo, mailer, EMAIL, SECRET)
    clock[0] += pr.CODE_MINUTES * 60
    assert not pr.reset_password(repo, EMAIL, mailer.sent[0][1], "new-password", SECRET)


def test_guesses_are_limited(env):
    repo, mailer, _, _ = env
    pr.send_code(repo, mailer, EMAIL, SECRET)
    code = mailer.sent[0][1]
    for _ in range(pr.MAX_ATTEMPTS):
        assert not pr.reset_password(repo, EMAIL, wrong(code), "new-password", SECRET)
    assert not pr.reset_password(repo, EMAIL, code, "new-password", SECRET)


def test_sending_is_rate_limited(env):
    repo, mailer, clock, _ = env
    for _ in range(2):
        pr.send_code(repo, mailer, EMAIL, SECRET)
    assert len(mailer.sent) == 1
    for _ in range(10):
        clock[0] += pr.RESEND_SECONDS
        pr.send_code(repo, mailer, EMAIL, SECRET)
    assert len(mailer.sent) == pr.MAX_SENDS
    clock[0] += pr.WINDOW_SECONDS
    pr.send_code(repo, mailer, EMAIL, SECRET)
    assert len(mailer.sent) == pr.MAX_SENDS + 1


def test_http_flow(monkeypatch):
    pytest.importorskip("httpx")
    from fastapi.testclient import TestClient
    from backend import main
    repo, mailer = MemoryRepo(), FakeMailer()
    monkeypatch.setattr(main, "repo", repo)
    monkeypatch.setattr(main, "mailer", None)
    c = TestClient(main.app)
    assert c.post("/api/auth/forgot", json={"email": EMAIL}).status_code == 503
    monkeypatch.setattr(main, "mailer", mailer)

    user = repo.create_user("R", EMAIL, hash_password("old-password"))
    known = c.post("/api/auth/forgot", json={"email": EMAIL})
    unknown = c.post("/api/auth/forgot", json={"email": "nobody@example.com"})
    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json()) == (200, {"ok": True})
    assert len(mailer.sent) == 1
    code = mailer.sent[0][1]

    real_time = pr.time.time
    with monkeypatch.context() as m:  # a session that began a minute ago
        m.setattr("backend.security.time.time", lambda: real_time() - 60)
        old = {"Authorization": "Bearer " + make_token(user["id"], main.settings.jwt_secret)}
    assert c.get("/api/me", headers=old).status_code == 200

    def reset(code, password="new-password"):
        return c.post("/api/auth/reset", json={"email": EMAIL, "code": code, "password": password}).status_code
    assert reset(code, "short") == 422
    assert reset(wrong(code)) == 400
    assert reset(code) == 200
    assert c.get("/api/me", headers=old).status_code == 401
    assert c.post("/api/auth/login", json={"email": EMAIL, "password": "old-password"}).status_code == 401
    r = c.post("/api/auth/login", json={"email": EMAIL, "password": "new-password"})
    assert r.status_code == 200
    assert c.get("/api/me", headers={"Authorization": "Bearer " + r.json()["token"]}).status_code == 200
