"""The public login shortcut uses the existing protected account flow."""
import argparse
from types import SimpleNamespace

import pytest

from hermes_cli.subcommands.login import build_login_parser
from hermes_cli import synapsek_account


def test_login_shortcut_dispatches_existing_account_flow(monkeypatch):
    parser = argparse.ArgumentParser(prog="hebri")
    build_login_parser(parser.add_subparsers(dest="command"), cmd_login=synapsek_account.login_command)
    observed = []
    monkeypatch.setattr(synapsek_account, "cli", lambda args: observed.append(vars(args)))
    args = parser.parse_args(["login", "--no-browser"])
    args.func(args)
    assert observed == [{"synapsek_action": "login", "no_browser": True}]
    assert "Synapsek" in parser.format_help()


@pytest.mark.parametrize("override", [
    {"provider": "nous"}, {"portal_url": "https://other.invalid"},
    {"inference_url": "https://other.invalid"}, {"insecure": True},
    {"client_id": "other-client"}, {"scope": "other-scope"},
])
def test_shortcut_rejects_foreign_provider_and_issuer_overrides(monkeypatch, override):
    def unexpected(_):
        pytest.fail("must not start authentication")
    monkeypatch.setattr(synapsek_account, "cli", unexpected)
    with pytest.raises(SystemExit):
        synapsek_account.login_command(SimpleNamespace(**override))
