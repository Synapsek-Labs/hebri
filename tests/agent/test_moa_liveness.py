"""Advisor progress reaches the watchdog without changing prompts or accounting."""
from copy import deepcopy
from types import SimpleNamespace

import pytest


@pytest.mark.parametrize('progress', [True, False])
def test_fanout_progress_uses_actual_chunks_and_restores_hook(monkeypatch, progress):
    from agent import moa_loop as moa, auxiliary_client as aux
    touches, outer_ticks = [], []
    agent = SimpleNamespace(_touch_activity=touches.append, _interrupt_requested=False)
    messages = [{'role': 'user', 'content': 'Answer using this fixed context'}]
    original = deepcopy(messages)
    monkeypatch.setattr(moa, '_trim_messages_for_reference', lambda messages, *a, **k: messages)
    monkeypatch.setattr(moa, '_maybe_apply_moa_cache_control', lambda messages, *a, **k: messages)
    monkeypatch.setattr(moa, '_price_reference_response', lambda *a: (0, 0, 0))
    def completion(**kwargs):
        if progress:
            aux._notify_aux_progress()
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='completed'))])
    monkeypatch.setattr(moa, 'call_llm', completion)
    with aux.aux_progress_hook(lambda: outer_ticks.append(True)):
        results = moa._run_references_parallel(
            [{'model': 'synthetic', 'provider': 'custom', 'base_url': 'http://127.0.0.1:1/v1'}],
            messages, agent=agent)
        aux._notify_aux_progress()
    assert results[0][1] == 'completed'
    assert any('stream progress' in item for item in touches) is progress
    assert any('references complete' in item for item in touches)
    assert outer_ticks == [True]
    assert messages == original


def test_display_failure_cannot_break_reference_completion():
    from agent.moa_loop import _touch_fanout_progress
    def broken(_): raise RuntimeError('display failed')
    _touch_fanout_progress(SimpleNamespace(_touch_activity=broken), 'done')
