"""A removed upstream upload destination must fail before collecting data."""
from types import SimpleNamespace

import pytest


def test_legacy_upload_never_collects_or_posts(monkeypatch):
    from hermes_cli import debug, diagnostics_upload

    def forbidden(*args, **kwargs):
        pytest.fail("legacy upload must not collect or send diagnostics")

    monkeypatch.setattr(debug, "collect_share_bundle", forbidden)
    monkeypatch.setattr(diagnostics_upload, "share_to_nous", forbidden)
    with pytest.raises(SystemExit, match="No report was uploaded"):
        debug.run_debug_share(SimpleNamespace(nous=True, yes=True, local=False, lines=200, no_redact=False))
