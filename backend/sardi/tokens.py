"""HMAC-signed one-tap acknowledge tokens (no DB lookup needed to verify authenticity)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


_secret_cache: str | None = None


def secret() -> str:
    global _secret_cache
    if _secret_cache is None:
        if os.environ.get("ACK_SECRET"):  # tests / local
            _secret_cache = os.environ["ACK_SECRET"]
        else:
            import boto3
            r = boto3.client("secretsmanager").get_secret_value(SecretId=os.environ["ACK_SECRET_ARN"])
            _secret_cache = r["SecretString"]
    return _secret_cache


def make_token(alert_id: str, ttl_s: int = 7 * 86400, key: str | None = None) -> str:
    body = _b64(json.dumps({"a": alert_id, "e": int(time.time()) + ttl_s}, separators=(",", ":")).encode())
    sig = _b64(hmac.new((key or secret()).encode(), body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def verify_token(token: str, key: str | None = None) -> str | None:
    """Return alert_id if the token is authentic and unexpired, else None."""
    try:
        body, sig = token.split(".", 1)
        good = _b64(hmac.new((key or secret()).encode(), body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, good):
            return None
        data = json.loads(_unb64(body))
        if data["e"] < time.time():
            return None
        return data["a"]
    except Exception:
        return None
