"""Exercise real file tools and home resolution without installed profiles or keys."""

import json

import pytest

from agent.file_safety import get_read_block_error, is_write_denied
from hermes_constants import reset_hermes_home_override, set_hermes_home_override
from tools.file_tools import read_file_tool, write_file_tool


@pytest.mark.parametrize("relative", ["auth.json", "mcp-tokens/demo.json", "vault/vault.key", "cache/bws_cache.json"])
def test_real_profile_switch_never_exposes_sibling_credentials(tmp_path, monkeypatch, relative):
    root = tmp_path / "hebri"
    homes = [root / "profiles" / name for name in ("a", "b")]
    monkeypatch.setenv("HERMES_HOME", str(root))
    for home in homes:
        path = home / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("SYNTHETIC_SECRET_MARKER", encoding="utf-8")

    for index in (0, 1, 0):
        token = set_hermes_home_override(homes[index])
        try:
            for home in homes:
                result = json.loads(read_file_tool(str(home / relative), task_id=f"profile-{index}"))
                assert result.get("error"), result
                assert "SYNTHETIC_SECRET_MARKER" not in json.dumps(result)
            notes = homes[1 - index] / "notes.md"
            write_file_tool(str(notes), "ordinary project notes", task_id=f"notes-{index}")
            assert notes.read_text(encoding="utf-8") == "ordinary project notes"
        finally:
            reset_hermes_home_override(token)


@pytest.mark.parametrize("relative", ["mcp-tokens/demo.json", "vault/vault.key", "cache/bws_cache.json", "sessions/example.json"])
def test_real_write_tool_preserves_sibling_protected_files(tmp_path, monkeypatch, relative):
    root = tmp_path / "hebri"
    monkeypatch.setenv("HERMES_HOME", str(root))
    path = root / "profiles" / "other" / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("SYNTHETIC_ORIGINAL", encoding="utf-8")
    result = json.loads(write_file_tool(str(path), "replacement", task_id="blocked-write"))
    assert result.get("error"), result
    assert path.read_text(encoding="utf-8") == "SYNTHETIC_ORIGINAL"


def test_fresh_home_without_profiles_and_ordinary_auth_file(tmp_path, monkeypatch):
    root = tmp_path / "fresh-hebri"
    root.mkdir()
    monkeypatch.setenv("HERMES_HOME", str(root))
    assert get_read_block_error(str(root / "auth.json"))
    project_auth = tmp_path / "project" / "auth.json"
    assert get_read_block_error(str(project_auth)) is None
    assert not is_write_denied(str(project_auth))
