"""Real messaging routes and profile writers; only vendor HTTP/restarts are substituted."""
import asyncio
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException


@pytest.fixture(autouse=True)
def isolated_home(tmp_path, monkeypatch):
    for key in ("HOME", "USERPROFILE", "HEBRI_HOME", "HERMES_HOME"):
        monkeypatch.setenv(key, str(tmp_path))
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("HERMES_TEST_ISOLATION", "1")
    monkeypatch.delenv("TELEGRAM_ONBOARDING_URL", raising=False)
    from hermes_cli.web_server_messaging import _telegram_onboarding_pairings
    _telegram_onboarding_pairings.clear()
    for name in ("alpha", "beta"):
        home = tmp_path / "profiles" / name
        home.mkdir(parents=True)
        (home / "config.yaml").write_text("{}", encoding="utf-8")
    yield
    _telegram_onboarding_pairings.clear()


def test_default_qr_fails_before_network_and_catalog_reports_manual(monkeypatch):
    from hermes_cli.web_server_messaging import _telegram_onboarding_request_sync
    from hermes_cli.web_routers.messaging import get_messaging_platforms
    def forbidden(*args, **kwargs):
        pytest.fail("No service is configured: no outbound HTTP is allowed")
    monkeypatch.setattr(httpx, "Client", forbidden)
    with pytest.raises(HTTPException) as caught:
        _telegram_onboarding_request_sync("POST", "/v1/telegram/pairings")
    assert caught.value.status_code == 503
    assert "BotFather" in caught.value.detail
    result = asyncio.run(get_messaging_platforms())
    telegram = next(p for p in result["platforms"] if p["id"] == "telegram")
    assert telegram["telegram_setup"] == {"qr_available": False}
    assert all("Hermes" not in p["description"] for p in result["platforms"])


@pytest.mark.parametrize("url", ["http://example.org", "https://user:secret@example.org", "https://example.org?token=abc", "https://example.org/#secret", "https://[broken", "https://example.org:8080"])
def test_qr_configuration_refuses_unsafe_destinations(url, monkeypatch):
    from hermes_cli.web_server_messaging import _telegram_onboarding_base_url
    monkeypatch.setenv("TELEGRAM_ONBOARDING_URL", url)
    assert _telegram_onboarding_base_url() == ""


@pytest.mark.parametrize("status,body", [(404, "<html>missing</html>"), (500, "[]"), (302, ""), (200, "[]")])
def test_qr_vendor_errors_are_bounded_and_do_not_leak_tokens(status, body, monkeypatch):
    from hermes_cli.web_server_messaging import _telegram_onboarding_request_sync
    monkeypatch.setenv("TELEGRAM_ONBOARDING_URL", "https://pairing.example.org")
    real_client = httpx.Client
    calls = []
    def respond(request):
        calls.append(request)
        return httpx.Response(status, text=body, headers={"location": "https://unrelated.example.org"})
    monkeypatch.setattr(httpx, "Client", lambda **kwargs: real_client(transport=httpx.MockTransport(respond), **kwargs))
    with pytest.raises(HTTPException) as caught:
        _telegram_onboarding_request_sync("GET", "/v1/telegram/pairings/test", bearer_token="private-test-token")
    assert caught.value.status_code in (404, 502)
    assert "private-test-token" not in caught.value.detail
    assert len(calls) == 1
    assert calls[0].url.host == "pairing.example.org"


def fake_pairing_service(monkeypatch, deep_link="https://t.me/newbot/hebri_manager/hebri_test_bot"):
    from hermes_cli import web_server_messaging as helpers
    monkeypatch.setenv("TELEGRAM_ONBOARDING_URL", "https://pairing.example.org")
    calls = []
    def request(method, path, **kwargs):
        calls.append((method, path))
        if method == "POST":
            return {"pairing_id": "test-pair", "poll_token": "private-poll-token",
                    "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat(),
                    "deep_link": deep_link, "qr_payload": "https://unrelated.example.org"}
        return {"status": "ready", "token": "123456789:fake-only-for-isolated-tests", "owner_user_id": "123456789"}
    monkeypatch.setattr(helpers, "_telegram_onboarding_request_sync", request)
    return calls


def test_qr_a_b_a_scope_and_actual_credential_write(tmp_path, monkeypatch):
    from hermes_cli.web_routers import messaging as routes
    from hermes_cli.web_models import TelegramOnboardingStart, TelegramOnboardingApply
    calls = fake_pairing_service(monkeypatch)
    monkeypatch.setattr(routes, "_restart_gateway_after", lambda *a, **kw: {"restart_started": False})
    start = asyncio.run(routes.start_telegram_onboarding(TelegramOnboardingStart(), "alpha"))
    assert start["qr_payload"] == start["deep_link"]  # discard untrusted independent QR payload
    assert "poll_token" not in start
    for operation in (
        lambda: routes.get_telegram_onboarding_status("test-pair", "beta"),
        lambda: routes.apply_telegram_onboarding("test-pair", TelegramOnboardingApply(allowed_user_ids=["123456789"]), "beta"),
        lambda: routes.cancel_telegram_onboarding("test-pair", "beta"),
    ):
        with pytest.raises(HTTPException) as caught:
            asyncio.run(operation())
        assert caught.value.status_code == 404
    assert len(calls) == 1
    ready = asyncio.run(routes.get_telegram_onboarding_status("test-pair", "alpha"))
    assert ready["status"] == "ready"
    assert "fake-only" not in json.dumps(ready)
    result = asyncio.run(routes.apply_telegram_onboarding("test-pair", TelegramOnboardingApply(allowed_user_ids=["123456789"]), "alpha"))
    assert result["ok"]
    assert "fake-only" in (tmp_path / "profiles/alpha/.env").read_text()
    assert not (tmp_path / "profiles/beta/.env").exists()
    assert not (tmp_path / ".env").exists()


def test_pairing_service_change_does_not_receive_existing_poll_secret(monkeypatch):
    from hermes_cli.web_routers import messaging as routes
    from hermes_cli.web_models import TelegramOnboardingStart
    calls = fake_pairing_service(monkeypatch)
    asyncio.run(routes.start_telegram_onboarding(TelegramOnboardingStart()))
    monkeypatch.setenv("TELEGRAM_ONBOARDING_URL", "https://different.example.org")
    with pytest.raises(HTTPException) as caught:
        asyncio.run(routes.get_telegram_onboarding_status("test-pair"))
    assert caught.value.status_code == 409
    assert len(calls) == 1


@pytest.mark.parametrize("link", ["https://evil.example/newbot/test", "https://t.me.evil.example/newbot/test", "javascript:alert(1)", "https://t.me/login", "https://[broken"])
def test_qr_rejects_non_managed_bot_links(link, monkeypatch):
    from hermes_cli.web_routers import messaging as routes
    from hermes_cli.web_models import TelegramOnboardingStart
    fake_pairing_service(monkeypatch, link)
    with pytest.raises(HTTPException) as caught:
        asyncio.run(routes.start_telegram_onboarding(TelegramOnboardingStart()))
    assert caught.value.status_code == 502


def test_generic_login_preserves_selected_provider_a_b_a(tmp_path, monkeypatch):
    from gateway.config import GatewayConfig
    from gateway.slash_commands_login import GatewayLoginCommandsMixin
    from hermes_cli import anon_auth
    from hermes_cli.config import save_config
    from hermes_cli.web_server_profiles import _config_profile_scope
    from hermes_cli.config_effective import load_user_config_effective
    class Runner(GatewayLoginCommandsMixin):
        config = GatewayConfig()
    runner = Runner()
    event = SimpleNamespace(source=SimpleNamespace(platform="telegram", chat_type="dm", chat_id="123456789", user_id="123456789"))
    def forbidden():
        pytest.fail("Unselected Nous identity must not be read")
    monkeypatch.setattr(anon_auth, "current_nous_state", forbidden)
    for profile, provider in (("alpha", "synapsek"), ("beta", "openrouter"), ("alpha", "synapsek")):
        with _config_profile_scope(profile):
            save_config({"model": {"provider": provider, "default": "test-model"}})
            result = asyncio.run(runner._handle_login_command(event))
            assert "Hebri Settings" in result
            assert load_user_config_effective()["model"]["provider"] == provider


def test_explicit_nous_login_remains_available(monkeypatch):
    from gateway.config import GatewayConfig
    from gateway.slash_commands_login import GatewayLoginCommandsMixin
    from hermes_cli import anon_auth
    from hermes_cli.config import save_config
    class Runner(GatewayLoginCommandsMixin):
        config = GatewayConfig()
    save_config({"model": {"provider": "nous"}})
    monkeypatch.setattr(anon_auth, "current_nous_state", lambda: {"auth_method": "oauth"})
    runner = Runner()
    event = SimpleNamespace(source=SimpleNamespace(platform="telegram", chat_type="dm", chat_id="123456789", user_id="123456789"))
    try:
        assert asyncio.run(runner._handle_login_command(event)) == anon_auth.UPGRADE_ALREADY_SIGNED_IN
    finally:
        runner._login_exec.shutdown(wait=True)


@pytest.mark.parametrize("name", ["telegram", "discord", "slack", "signal", "whatsapp", "matrix", "email"])
def test_common_gateways_deny_unknown_senders_and_honor_explicit_user_grant(name, monkeypatch):
    from gateway.authz_mixin import GatewayAuthorizationMixin
    from gateway.config import GatewayConfig, Platform
    from gateway.session import SessionSource
    for key in os.environ:
        if key.endswith(("_ALLOWED_USERS", "_ALLOW_ALL_USERS", "_ALLOWED_ROLES")):
            monkeypatch.delenv(key, raising=False)
    runner = GatewayAuthorizationMixin()
    runner.config = GatewayConfig()
    source = SessionSource(platform=Platform(name), chat_id="test-dm", user_id="123456789")
    assert not runner._is_user_authorized(source)
    monkeypatch.setenv(f"{name.upper()}_ALLOWED_USERS", "987654321")
    assert not runner._is_user_authorized(source)
    monkeypatch.setenv(f"{name.upper()}_ALLOWED_USERS", "123456789")
    assert runner._is_user_authorized(source)


def test_manual_save_redacts_secrets_and_cannot_cross_profile(tmp_path, monkeypatch):
    from hermes_cli.web_routers import messaging as routes
    from hermes_cli.web_models import MessagingPlatformUpdate
    monkeypatch.setattr(routes, "_notify_multiplexer_hot_serve", lambda profile: False)
    for profile, token in (("alpha", "123456789:alpha-isolated-test-token-not-a-real-bot"), ("beta", "123456789:beta-isolated-test-token-not-a-real-bot")):
        result = asyncio.run(routes.update_messaging_platform("telegram", MessagingPlatformUpdate(env={"TELEGRAM_BOT_TOKEN": token, "TELEGRAM_ALLOWED_USERS": "123456789"}, enabled=False), profile))
        assert result["ok"]
        assert token in (tmp_path / "profiles" / profile / ".env").read_text()
    for profile in ("alpha", "beta", "alpha"):
        result = asyncio.run(routes.get_messaging_platforms(profile))
        encoded = json.dumps(result)
        assert "alpha-isolated-test-token" not in encoded
        assert "beta-isolated-test-token" not in encoded
        tg = next(p for p in result["platforms"] if p["id"] == "telegram")
        assert not tg["enabled"]
        assert next(f for f in tg["env_vars"] if f["key"] == "TELEGRAM_BOT_TOKEN")["is_set"]
    before = (tmp_path / "profiles/alpha/.env").read_bytes()
    with pytest.raises(HTTPException):
        asyncio.run(routes.update_messaging_platform("telegram", MessagingPlatformUpdate(env={"OPENROUTER_API_KEY": "must-not-write"}, clear_env=["TELEGRAM_BOT_TOKEN"]), "alpha"))
    assert (tmp_path / "profiles/alpha/.env").read_bytes() == before


def test_relay_requires_its_own_identity_instead_of_implicit_nous(monkeypatch):
    from gateway import relay
    from hermes_cli import auth
    for key in os.environ:
        if key.startswith("GATEWAY_RELAY_IDP_"):
            monkeypatch.delenv(key, raising=False)
    calls = []
    monkeypatch.setattr(auth, "resolve_nous_access_token", lambda: calls.append("nous") or "synthetic-token")
    for provider in (None, "synapsek", "openrouter", "nous"):
        monkeypatch.setattr(relay, "_load_cfg", lambda: {"model": {"provider": provider}})
        if provider == "nous":
            assert relay._resolve_relay_identity_token() == "synthetic-token"
        else:
            with pytest.raises(RuntimeError, match="relay's own credentials"):
                relay._resolve_relay_identity_token()
            assert calls == []
    assert calls == ["nous"]


def test_messaging_api_requires_dashboard_auth(monkeypatch):
    from hermes_cli import web_server
    async def exercise():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=web_server.app), base_url="http://127.0.0.1") as client:
            for method, path in (("GET", "/api/messaging/platforms"), ("POST", "/api/messaging/telegram/onboarding/start")):
                response = await client.request(method, path, json={} if method == "POST" else None)
                assert response.status_code == 401
            response = await client.post("/api/messaging/telegram/onboarding/start", headers={"Authorization": f"Bearer {web_server._SESSION_TOKEN}"}, json={})
            assert response.status_code == 503
            assert "BotFather" in response.json()["detail"]
    asyncio.run(exercise())


def test_cli_setup_without_service_uses_manual_token_and_no_network(monkeypatch):
    from hermes_cli import setup, setup_platforms, telegram_managed_bot
    def forbidden(*a, **kw):
        pytest.fail("Unconfigured CLI QR must not access a network or offer an automatic choice")
    monkeypatch.setattr(httpx, "post", forbidden)
    monkeypatch.setattr(setup, "prompt", forbidden)
    monkeypatch.setattr(setup_platforms, "_prompt_telegram_bot_token", lambda: "synthetic-manual-token")
    assert telegram_managed_bot.create_pairing() is None
    assert telegram_managed_bot.auto_setup_telegram_bot_result() is None
    assert setup_platforms._obtain_telegram_token() == ("synthetic-manual-token", None)


def test_cli_pairing_keeps_token_bound_to_service_and_qr_to_telegram(monkeypatch):
    from hermes_cli import telegram_managed_bot as client
    url = "https://pairing.example.org"
    monkeypatch.setenv("TELEGRAM_ONBOARDING_URL", url)
    monkeypatch.setattr(httpx, "post", lambda *a, **kw: httpx.Response(201, json={
        "pairing_id": "id/with?reserved", "poll_token": "synthetic-poll-token", "suggested_username": "test_bot",
        "deep_link": "https://t.me/newbot/manager_bot/test_bot", "qr_payload": "https://evil.example"
    }))
    pairing = client.create_pairing()
    assert pairing and pairing.qr_payload == pairing.deep_link
    calls = []
    def get(target, **kwargs):
        calls.append(target)
        assert kwargs["follow_redirects"] is False
        return httpx.Response(200, json={"status": "ready", "token": "123456789:" + "x" * 35})
    monkeypatch.setattr(httpx, "get", get)
    assert client.poll_pairing_result_once("https://other.example", pairing) is None
    assert not calls
    assert client.poll_pairing_result_once(url, pairing) is not None
    assert calls == [url + "/v1/telegram/pairings/id%2Fwith%3Freserved"]
