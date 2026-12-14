"""Desktop account transport must survive real launch/routed/launch scope changes."""
import json
import os
import subprocess
import sys
import pytest


@pytest.mark.parametrize('url', ['https://remote.invalid/v1', 'http://127.0.0.1:1/other',
                               'http://user@127.0.0.1:1/v1', 'http://127.0.0.1:1/v1?token=x'])
def test_desktop_transport_does_not_share_a_nonlocal_or_mixed_destination(monkeypatch, url):
    from tui_gateway import launch_profile_policy as policy
    monkeypatch.setattr(policy, '_snapshot', {'HERMES_DESKTOP': '1',
        'HEBRI_SYNAPSEK_BRIDGE_TOKEN': 'synthetic', 'HEBRI_SYNAPSEK_BRIDGE_URL': url})
    assert policy.desktop_synapsek_transport_scope() == {}


@pytest.mark.parametrize('desktop', [True, False])
def test_desktop_synapsek_transport_across_real_profile_scopes(tmp_path, desktop):
    homes = {name: tmp_path / name for name in ('alpha', 'beta')}
    for name, home in homes.items():
        home.mkdir()
        (home / 'config.yaml').write_text(json.dumps({'model': {'provider': 'synapsek', 'default': 'synapsek-auto'}}))
        (home / '.env').write_text(f'PROFILE_TEST_SECRET={name}\n')
    code = r'''
import json, os
from pathlib import Path
from agent.secret_scope import get_secret, set_multiplex_active
from hermes_cli.runtime_provider import resolve_runtime_provider
from tui_gateway import server
from tui_gateway.launch_profile_policy import capture_launch_env
homes = json.loads(os.environ['TEST_PROFILE_HOMES'])
desktop = os.environ['HERMES_DESKTOP'] == '1'
capture_launch_env()
set_multiplex_active(True)
os.environ['HEBRI_SYNAPSEK_BRIDGE_TOKEN'] = 'later-untrusted-env'
for name in ('alpha', 'beta', 'alpha'):
    with server._session_profile_runtime_scope({'profile_home': None if name == 'alpha' else homes[name]}):
        assert get_secret('PROFILE_TEST_SECRET') == name
        if name == 'beta':
            assert get_secret('OPENROUTER_API_KEY') is None
        if name == 'beta' and not desktop:
            from hermes_cli.auth_constants import AuthError
            try:
                resolve_runtime_provider(requested='synapsek', target_model='synapsek-auto')
            except AuthError:
                continue
            raise AssertionError('Non-desktop host borrowed the launch account')
        try:
            runtime = resolve_runtime_provider(requested='synapsek', target_model='synapsek-auto')
        except Exception as error:
            raise AssertionError(f'{name} profile: {error}') from error
        assert runtime['api_key'] == 'synthetic-desktop-capability'
        assert runtime['base_url'] == 'http://127.0.0.1:1/v1'
print('profile transport verified')
'''
    env = {**os.environ, 'HERMES_HOME': str(homes['alpha']), 'HEBRI_HOME': str(homes['alpha']),
           'HERMES_SHARED_AUTH_DIR': str(tmp_path / 'shared'), 'HERMES_DESKTOP': '1' if desktop else '0',
           'OPENROUTER_API_KEY': 'synthetic-launch-only-provider-key',
           'HEBRI_SYNAPSEK_BRIDGE_TOKEN': 'synthetic-desktop-capability',
           'HEBRI_SYNAPSEK_BRIDGE_URL': 'http://127.0.0.1:1/v1',
           'TEST_PROFILE_HOMES': json.dumps({k: str(v) for k, v in homes.items()})}
    result = subprocess.run([sys.executable, '-c', code], env=env, capture_output=True, text=True, timeout=60)
    assert result.returncode == 0, result.stdout + result.stderr
