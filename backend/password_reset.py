"""Forgotten-password flow: a 6-digit code sent by email.

Codes are stored only as an HMAC, expire after CODE_MINUTES, work once, and allow
MAX_ATTEMPTS guesses. Each account gets at most MAX_SENDS codes per hour, which
also caps how many guesses an attacker can make.
"""
import hashlib
import hmac
import logging
import secrets
import time

from .security import hash_password

CODE_MINUTES = 10
MAX_ATTEMPTS = 5
RESEND_SECONDS = 60
MAX_SENDS = 5
WINDOW_SECONDS = 3600

log = logging.getLogger("uvicorn.error")


def _digest(user_id: str, code: str, secret: str) -> str:
    return hmac.new(secret.encode(), f"reset:{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def send_code(repo, mailer, email: str, secret: str) -> None:
    """Runs after the response is sent, so callers cannot tell whether the account exists."""
    user = repo.find_user_by_email(email)
    if not user:
        return
    now = time.time()
    old = repo.get_reset(user["id"])
    if old and now - old["sent_at"] < RESEND_SECONDS:
        return
    same_window = bool(old) and now - old["window_start"] < WINDOW_SECONDS
    if same_window and old["sends"] >= MAX_SENDS:
        log.warning("Password reset: hourly code limit reached for user %s", user["id"])
        return
    code = f"{secrets.randbelow(10 ** 6):06d}"
    rec = {"code_hash": _digest(user["id"], code, secret), "attempts": 0, "sent_at": now,
           "expires": now + CODE_MINUTES * 60,
           "window_start": old["window_start"] if same_window else now,
           "sends": old["sends"] + 1 if same_window else 1}
    if not repo.replace_reset(user["id"], old["sent_at"] if old else None, rec):
        return  # a simultaneous request already sent one
    try:
        mailer.send(user["email"], "Your ClearArtham password reset code",
                    f"Your password reset code is {code}\n\n"
                    f"It expires in {CODE_MINUTES} minutes and can be used once.\n"
                    "If you did not ask for this, ignore this email. Your password has not changed.\n")
    except Exception as e:  # network, login or recipient errors; never log the code
        log.error("Password reset: could not send email (%s: %s)", type(e).__name__, e)


def reset_password(repo, email: str, code: str, new_password: str, secret: str) -> bool:
    user = repo.find_user_by_email(email)
    if not user:
        return False
    rec = repo.take_reset_attempt(user["id"], time.time(), MAX_ATTEMPTS)
    if not rec or not hmac.compare_digest(rec["code_hash"], _digest(user["id"], code, secret)):
        return False
    if not repo.consume_reset(user["id"], rec["code_hash"]):
        return False
    repo.set_password(user["id"], hash_password(new_password), int(time.time()))
    return True
