"""Settings, read from environment variables or a .env file in the project root."""
import os
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_env_file() -> None:
    path = ROOT / ".env"
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_env_file()


class Settings:
    mongodb_uri: str = os.getenv("MONGODB_URI", "")
    mongodb_db: str = os.getenv("MONGODB_DB", "nyaya")

    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_embed_model: str = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-001")
    gemini_gen_model: str = os.getenv("GEMINI_GEN_MODEL", "gemini-3.5-flash-lite")
    embed_dim: int = int(os.getenv("EMBED_DIM", "768"))

    jwt_secret: str = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
    jwt_secret_is_ephemeral: bool = not os.getenv("JWT_SECRET")
    token_hours: int = int(os.getenv("TOKEN_HOURS", "12"))

    # Email for password reset codes. Port 465 uses SSL; other ports use STARTTLS.
    smtp_host: str = os.getenv("SMTP_HOST", "")
    smtp_port: int = int(os.getenv("SMTP_PORT") or "587")
    smtp_user: str = os.getenv("SMTP_USER", "")
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    smtp_from: str = os.getenv("SMTP_FROM", "")

    # Sends the codes over HTTPS instead, for hosts that block email ports (Render's free plan does).
    brevo_api_key: str = os.getenv("BREVO_API_KEY", "")

    max_upload_bytes: int = 4 * 1024 * 1024  # Vercel refuses requests over about 4.5 MB
    max_chars: int = 300_000


settings = Settings()
