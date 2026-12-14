"""Native Mac discovery without altering real apps, permissions or installed profiles."""
import os
import subprocess
import sys

import pytest

from tools.computer_use.cua_backend_driver import _candidate_cua_driver_commands, resolve_cua_driver_cmd


def test_explicit_driver_override_never_falls_back(tmp_path, monkeypatch):
    missing = str(tmp_path / 'missing-driver')
    monkeypatch.setenv('HERMES_CUA_DRIVER_CMD', missing)
    assert _candidate_cua_driver_commands() == [missing]
    assert resolve_cua_driver_cmd() is None


@pytest.mark.skipif(sys.platform != 'darwin', reason='Actual macOS path/exec contract; run on both native Mac CI jobs')
def test_finder_style_environment_discovers_user_app_without_cli_link(tmp_path, monkeypatch):
    binary = tmp_path / 'Applications' / 'CuaDriver.app' / 'Contents' / 'MacOS' / 'cua-driver'
    binary.parent.mkdir(parents=True)
    binary.write_text('#!/bin/sh\nprintf "fixture-driver\\n"\n', encoding='utf-8')
    binary.chmod(0o700)
    monkeypatch.setenv('HOME', str(tmp_path))
    monkeypatch.setenv('PATH', str(tmp_path / 'empty-bin'))
    monkeypatch.delenv('HERMES_CUA_DRIVER_CMD', raising=False)
    # Candidate locations may contain a driver on a developer's real Mac. Only
    # the private fixture and the system app fallback are relevant to this case.
    candidates = _candidate_cua_driver_commands()
    assert '/Applications/CuaDriver.app/Contents/MacOS/cua-driver' in candidates
    assert str(binary) in candidates
    from tools.computer_use import cua_backend_driver as driver
    monkeypatch.setattr(driver, '_candidate_cua_driver_commands', lambda override=None: [
        candidates[0], str(binary), '/Applications/CuaDriver.app/Contents/MacOS/cua-driver'])
    resolved = resolve_cua_driver_cmd()
    assert resolved == str(binary)
    result = subprocess.run([resolved, '--version'], env=dict(os.environ), capture_output=True, text=True, timeout=5)
    assert result.returncode == 0 and result.stdout.strip() == 'fixture-driver'
