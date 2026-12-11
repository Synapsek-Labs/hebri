"""Managed-account failures must not ask users for a shared provider key."""
from types import SimpleNamespace

from agent.error_classifier import classify_api_error
from agent.turn_failure_copy import nonretryable_copy
from agent.turn_recovery import _print_nonretryable_auth_guidance


def test_synapsek_refusal_points_chat_and_terminal_to_account_settings():
    error = RuntimeError("HTTP 403: personal_paid_plan_required")
    error.status_code = 403
    classified = classify_api_error(error, provider="synapsek", model="synapsek-auto")
    chat = nonretryable_copy(classified, provider="synapsek", model="synapsek-auto", summary=str(error))
    printed = []
    agent = SimpleNamespace(log_prefix="", _vprint=lambda line, **kwargs: printed.append(line))
    _print_nonretryable_auth_guidance(agent, classified, status_code=403, provider="synapsek", base_url="", model="synapsek-auto")
    for text in [chat, "\n".join(printed)]:
        assert "Billing" in text
        assert "device" in text.lower()
        assert "API key" not in text
        assert "hebri login" in text


def test_own_provider_key_recovery_is_preserved():
    error = RuntimeError("HTTP 401: invalid_api_key")
    error.status_code = 401
    classified = classify_api_error(error, provider="openrouter", model="fixture")
    text = nonretryable_copy(classified, provider="openrouter", model="fixture", summary=str(error))
    assert "API key" in text
    assert "Synapsek account" not in text
