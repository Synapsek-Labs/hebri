"""``hebri login`` subcommand parser."""

from __future__ import annotations

import argparse
from typing import Callable


def build_login_parser(subparsers, *, cmd_login: Callable) -> None:
    """Connect Synapsek; old provider flags are parsed only to reject safely."""
    login_parser = subparsers.add_parser(
        "login", help="Connect your Synapsek account and use Synapsek Auto",
        description="Sign in in your browser, approve this device, and use Synapsek Auto. "
            "An eligible paid plan is required. Use `hebri model` for your own provider.")
    # Keep parsing legacy options to return a safe migration message. Never
    # send a Synapsek credential to a caller-selected issuer or disable TLS.
    login_parser.add_argument(
        "--provider", default=None, help="Use synapsek; for another provider use `hebri model`")
    login_parser.add_argument("--portal-url", help=argparse.SUPPRESS)
    login_parser.add_argument(
        "--inference-url", help=argparse.SUPPRESS)
    login_parser.add_argument(
        "--client-id", default=None, help=argparse.SUPPRESS)
    login_parser.add_argument("--scope", default=None, help=argparse.SUPPRESS)
    login_parser.add_argument(
        "--no-browser", action="store_true",
        help="Do not attempt to open the browser automatically")
    login_parser.add_argument(
        "--timeout", type=float, default=None, help=argparse.SUPPRESS)
    login_parser.add_argument("--ca-bundle", help=argparse.SUPPRESS)
    login_parser.add_argument(
        "--insecure", action="store_true", help=argparse.SUPPRESS)
    login_parser.set_defaults(func=cmd_login)
