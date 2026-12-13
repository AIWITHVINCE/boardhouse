from __future__ import annotations

import html
import json
import logging
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlparse
from urllib.request import Request, urlopen
from uuid import UUID

from fastapi import HTTPException

from app.core.settings import get_settings


logger = logging.getLogger("boardly.email")
RESEND_EMAILS_URL = "https://api.resend.com/emails"


class EmailDeliveryError(Exception):
    pass


def _password_reset_configuration() -> tuple[str, str, str]:
    settings = get_settings()
    api_key = settings.resend_api_key
    from_address = settings.email_from_address
    public_app_url = settings.public_app_url
    if not api_key or not from_address or not public_app_url:
        raise HTTPException(
            status_code=503,
            detail="Password recovery is temporarily unavailable.",
            headers={"Retry-After": "60"},
        )
    if any(ord(character) < 32 or ord(character) == 127 for character in from_address):
        raise HTTPException(status_code=503, detail="Password recovery is temporarily unavailable.")
    if any(character.isspace() for character in api_key):
        raise HTTPException(status_code=503, detail="Password recovery is temporarily unavailable.")
    parsed = urlparse(public_app_url)
    local_http = settings.environment == "development" and parsed.hostname in {
        "localhost", "127.0.0.1", "::1"
    }
    if (
        parsed.scheme != "https" and not (parsed.scheme == "http" and local_http)
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.path not in {"", "/"}
        or parsed.query
        or parsed.fragment
    ):
        raise HTTPException(status_code=503, detail="Password recovery is temporarily unavailable.")
    return api_key, from_address, public_app_url.rstrip("/")


def send_password_reset_email(email: str, raw_token: str, token_id: UUID) -> None:
    api_key, from_address, app_url = _password_reset_configuration()
    # Keep the credential in the URL fragment so it is not sent in HTTP requests
    # or included in ordinary reverse-proxy access logs.
    reset_url = f"{app_url}/#reset_token={quote(raw_token, safe='')}"
    safe_url = html.escape(reset_url, quote=True)
    body = {
        "from": from_address,
        "to": [email],
        "subject": "Reset your Boardly password",
        "html": (
            "<p>We received a request to reset your Boardly password.</p>"
            f'<p><a href="{safe_url}">Choose a new password</a></p>'
            "<p>This link expires in 30 minutes and can only be used once. "
            "If you did not request this, you can ignore this email.</p>"
        ),
        "text": (
            "We received a request to reset your Boardly password.\n\n"
            f"Choose a new password: {reset_url}\n\n"
            "This link expires in 30 minutes and can only be used once. "
            "If you did not request this, you can ignore this email."
        ),
    }
    request = Request(
        RESEND_EMAILS_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Idempotency-Key": f"boardly-password-reset/{token_id}",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=10) as response:
            if not 200 <= response.status < 300:
                raise EmailDeliveryError("Email provider rejected the request.")
    except (HTTPError, URLError, TimeoutError, OSError, EmailDeliveryError) as error:
        # Provider responses can contain recipient or account data; do not log them.
        logger.warning(
            "password_reset_email_delivery_failed",
            extra={"event_category": "password_recovery", "outcome": "failure", "error_type": type(error).__name__},
        )
        raise EmailDeliveryError("Password reset email could not be delivered.") from None


def ensure_password_reset_available() -> None:
    _password_reset_configuration()
