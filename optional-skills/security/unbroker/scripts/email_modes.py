"""Email modes A/B/C helpers + anti-phishing verification-link extraction.

Mode A (default): render a ready-to-send draft to disk; the operator sends it.
Mode B/C: the agent SENDS via a Hermes email mechanism (IMAP/SMTP gateway,
`himalaya`, AgentMail, or Gmail via `google-workspace`) and READS the reply to
resolve the verification link with `extract_verification_link`. Those transports
are driven by the agent through native tools; this module stays network-free so
the hermetic tests pass.
"""
from __future__ import annotations

import re
import ipaddress
from urllib.parse import urlsplit
from pathlib import Path

import legal
import paths
import storage

_LINK_RE = re.compile(r"https?://[^\s\"'<>)\]]+", re.IGNORECASE)
_VERIFY_HINTS = ("opt", "remov", "verif", "confirm", "unsubscrib", "suppress", "delete", "privacy")


def render_draft(broker: dict, fields: dict, out_dir: Path | None = None) -> Path:
    """Mode A: write a ready-to-send opt-out email for the operator to send."""
    _validate_filename_part(str(broker.get("id", "broker")))
    body = legal.render_optout_email(broker, fields)
    out_dir = out_dir or (paths.data_dir() / "drafts")
    out_dir.mkdir(parents=True, exist_ok=True)
    fp = out_dir / f"{broker.get('id', 'broker')}.txt"
    return storage.write_sensitive_text(fp, body)


def render_request_draft(broker: dict, fields: dict, kind: str = "generic",
                         out_dir: Path | None = None) -> Path:
    """Mode A: write a ready-to-send request of a specific KIND.

    kind: generic | ccpa | ccpa_agent | ccpa_indirect | gdpr. Used for indirect-exposure
    (ccpa_indirect) and explicit legal requests, where the generic opt-out wording is wrong.
    The filename is suffixed with the kind so an indirect request does not overwrite an opt-out draft.
    """
    _validate_filename_part(str(broker.get("id", "broker")))
    _validate_filename_part(kind)
    body = legal.render_request(kind, broker, fields)
    out_dir = out_dir or (paths.data_dir() / "drafts")
    out_dir.mkdir(parents=True, exist_ok=True)
    suffix = "" if kind == "generic" else f"-{kind}"
    fp = out_dir / f"{broker.get('id', 'broker')}{suffix}.txt"
    return storage.write_sensitive_text(fp, body)


def _validate_filename_part(value: str) -> None:
    if not re.fullmatch(r"[A-Za-z0-9_-]+", value):
        raise ValueError("Invalid draft filename")


def _https_host(url: str) -> str | None:
    try:
        parsed = urlsplit(url)
        host = (parsed.hostname or "").lower().rstrip(".")
        if (parsed.scheme != "https" or parsed.username is not None
                or parsed.password is not None or parsed.port not in (None, 443)
                or not host or "." not in host or "\\" in url
                or any(ord(c) < 33 for c in url)):
            return None
        try:
            ipaddress.ip_address(host)
        except ValueError:
            pass
        else:
            return None
        return host.encode("idna").decode("ascii")
    except (ValueError, UnicodeError):
        return None


def extract_verification_link(email_body: str, broker: dict | None = None) -> str | None:
    """Return only an HTTPS link on an explicitly configured broker host.

    Keywords, URL paths and query strings are not evidence of ownership. A
    third-party verification host requires a separately reviewed configuration;
    no registrable-domain guessing or substring matching is performed here.
    This parser does not authorize redirects or navigate the returned link.
    """
    if not broker:
        return None
    allowed = {_https_host((broker.get(section) or {}).get("url") or "")
               for section in ("optout", "search")}
    allowed.discard(None)
    for link in _LINK_RE.findall(email_body or ""):
        if _https_host(link) in allowed:
            return link
    return None
