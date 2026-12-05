"""Turn timings survive a real SQLite reopen and remain scoped to their durable owner."""
from contextlib import contextmanager
import logging
from types import SimpleNamespace

from hermes_state import SessionDB
from tui_gateway import prompt_turn


def test_completed_turn_timing_survives_reopen_and_compression_owner(tmp_path, monkeypatch):
    path = tmp_path / 'state.db'
    db = SessionDB(path)
    db.create_session('old', 'desktop')
    db.create_session('tip', 'desktop')
    rid = db.append_message('tip', 'assistant', 'Done', display_metadata={'other': 'preserved'})

    @contextmanager
    def owner_db(session):
        yield db

    monkeypatch.setattr(prompt_turn, '_session_db', owner_db, raising=False)
    monkeypatch.setattr(prompt_turn, 'logger', logging.getLogger(__name__), raising=False)
    monkeypatch.setattr(prompt_turn.time, 'monotonic', lambda: 130.5)
    st = prompt_turn._TurnRun(SimpleNamespace(session_id='tip'), None, None, True)
    st.started_monotonic = 10
    st.result = {'messages': [{'role': 'assistant', 'content': 'Done'}]}
    receipt = {'final_assistant_row_id': rid}
    prompt_turn._save_turn_timing({'session_key': 'old'}, st, receipt)
    assert receipt['duration_s'] == 120.5
    assert st.result['messages'][0]['content'] == 'Done'
    assert not db.set_message_turn_timing('old', rid, {'duration_s': 999, 'completed_at': 100})
    assert not db.set_message_turn_timing('tip', rid, {'duration_s': float('nan'), 'completed_at': 100})
    db.close()
    reopened = SessionDB(path)
    try:
        row = reopened.get_messages('tip')[0]
        assert row['display_metadata']['other'] == 'preserved'
        assert row['display_metadata']['turn_timing'] == {
            'duration_s': 120.5, 'completed_at': receipt['completed_at']}
        assert row['content'] == 'Done'
    finally:
        reopened.close()


def test_missing_final_receipt_does_not_claim_completed_timing():
    st = prompt_turn._TurnRun(None, None, None, True)
    receipt = {'row_ids': [1], 'complete': False}
    prompt_turn._save_turn_timing({}, st, receipt)
    assert 'duration_s' not in receipt
