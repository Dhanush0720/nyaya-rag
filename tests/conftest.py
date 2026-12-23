"""Keep tests offline: blank these before backend.config reads .env, so tests never
touch the real database, Gemini or mail server."""
import os

for _key in ("MONGODB_URI", "GEMINI_API_KEY", "SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM", "BREVO_API_KEY"):
    os.environ[_key] = ""
