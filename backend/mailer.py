"""Outgoing email, over SMTP or over HTTPS with Brevo."""
import smtplib
import ssl
from email.message import EmailMessage

import requests


class SmtpMailer:
    def __init__(self, host: str, port: int, user: str, password: str, sender: str):
        self.host, self.port, self.user, self.password = host, port, user, password
        self.sender = sender or user

    def send(self, to: str, subject: str, body: str) -> None:
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = self.sender, to, subject
        msg.set_content(body)
        ctx = ssl.create_default_context()
        if self.port == 465:
            smtp = smtplib.SMTP_SSL(self.host, self.port, timeout=20, context=ctx)
        else:
            smtp = smtplib.SMTP(self.host, self.port, timeout=20)
        with smtp:
            # Always encrypt, except to a mail catcher on this machine.
            if self.port != 465 and self.host not in ("localhost", "127.0.0.1"):
                smtp.starttls(context=ctx)
            if self.user:
                smtp.login(self.user, self.password)
            smtp.send_message(msg)


class BrevoMailer:
    """The sender address must first be verified in the Brevo account."""

    def __init__(self, api_key: str, sender: str, session=None):
        self.api_key, self.sender = api_key, sender
        self.session = session or requests.Session()

    def send(self, to: str, subject: str, body: str) -> None:
        resp = self.session.post(
            "https://api.brevo.com/v3/smtp/email", headers={"api-key": self.api_key}, timeout=20,
            json={"sender": {"name": "ClearArtham", "email": self.sender}, "to": [{"email": to}],
                  "subject": subject, "textContent": body})
        if resp.status_code >= 300:
            raise RuntimeError(f"Brevo refused the email ({resp.status_code}): {resp.text[:200]}")


def make_mailer(settings):
    """None when no way of sending email is configured."""
    sender = settings.smtp_from or settings.smtp_user
    if settings.brevo_api_key and sender:
        return BrevoMailer(settings.brevo_api_key, sender)
    if not settings.smtp_host or not (settings.smtp_from or settings.smtp_user):
        return None
    return SmtpMailer(settings.smtp_host, settings.smtp_port, settings.smtp_user,
                      settings.smtp_password, settings.smtp_from)
