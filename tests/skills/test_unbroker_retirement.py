"""Retired data cannot re-enter the catalog; private histories remain intact."""
import importlib
import json
import smtplib
import ssl
import sys
from pathlib import Path

import pytest


@pytest.fixture
def modules(tmp_path, monkeypatch):
    scripts = Path(__file__).resolve().parents[2] / 'optional-skills/security/unbroker/scripts'
    monkeypatch.syspath_prepend(str(scripts))
    monkeypatch.setenv('PDD_DATA_DIR', str(tmp_path / 'private'))
    names = ['paths', 'storage', 'crypto', 'brokers', 'badbool', 'legal', 'email_modes', 'emailer', 'pdd']
    previous = {name: sys.modules.pop(name, None) for name in names}
    loaded = {name: importlib.import_module(name) for name in names}
    yield loaded
    for name in names:
        sys.modules.pop(name, None)
        if previous[name] is not None:
            sys.modules[name] = previous[name]


def test_retired_cache_is_ignored_and_history_preserved(modules):
    paths = modules['paths']
    cache = paths.brokers_cache_path()
    cache.parent.mkdir(parents=True)
    cache.write_text(json.dumps([{'id': 'old-broker', 'name': 'Old broker'}]))
    history = paths.ledger_path('example')
    history.parent.mkdir(parents=True)
    history.write_text('{"requests": ["saved"]}')
    before = {p: p.read_bytes() for p in (cache, history)}
    assert modules['brokers'].load_all() == []
    with pytest.raises(RuntimeError, match='retired'):
        modules['badbool'].refresh()
    with pytest.raises(SystemExit, match='retired'):
        modules['pdd'].main(['setup'])
    assert {p: p.read_bytes() for p in before} == before


@pytest.mark.parametrize('candidate', [
    'https://attacker.example/verify', 'http://broker.example/verify',
    'https://broker.example.attacker.example/confirm',
    'https://attacker.example/?next=broker.example/confirm',
    'https://broker.example@attacker.example/verify',
    'https://user:pass@broker.example/verify', 'https://broker.example:444/verify',
    'https://127.0.0.1/verify', 'https://localhost/verify',
])
def test_verification_links_require_exact_https_host(modules, candidate):
    broker = {'optout': {'url': 'https://broker.example/remove'}}
    assert modules['email_modes'].extract_verification_link(candidate, broker) is None
    good = 'https://broker.example/confirm?token=synthetic'
    assert modules['email_modes'].extract_verification_link(candidate + ' ' + good, broker) == good
    assert modules['email_modes'].extract_verification_link(good) is None


def test_encrypted_draft_never_writes_plaintext_and_failure_is_closed(modules, monkeypatch, tmp_path):
    crypto = modules['crypto']
    monkeypatch.setattr(crypto, 'encryption_setting', lambda: 'age')
    monkeypatch.setattr(crypto, 'age_available', lambda: True)
    monkeypatch.setattr(crypto, 'encrypt', lambda data: b'age-encrypted-test')
    monkeypatch.setattr(modules['legal'], 'render_optout_email', lambda *args: 'PRIVATE SUBJECT')
    path = modules['email_modes'].render_draft({'id': 'example'}, {}, tmp_path / 'drafts')
    assert path.suffix == '.age'
    assert path.read_bytes() == b'age-encrypted-test'
    assert not path.with_suffix('').exists()
    monkeypatch.setattr(crypto, 'age_available', lambda: False)
    with pytest.raises(RuntimeError, match='refusing plaintext'):
        modules['email_modes'].render_draft({'id': 'second'}, {}, tmp_path / 'drafts')
    assert len(list((tmp_path / 'drafts').iterdir())) == 1
    with pytest.raises(ValueError):
        modules['email_modes'].render_draft({'id': '../escape'}, {}, tmp_path / 'drafts')


def test_corrupt_encryption_config_is_not_plaintext_opt_in(modules):
    config = modules['paths'].config_path()
    config.parent.mkdir(parents=True)
    config.write_text('{broken')
    with pytest.raises(RuntimeError, match='refusing plaintext'):
        modules['crypto'].encryption_setting()


@pytest.mark.parametrize('failure', [smtplib.SMTPNotSupportedError('No TLS'),
                                     ssl.SSLCertVerificationError('Bad certificate')])
def test_no_smtp_login_or_retry_after_tls_failure(modules, failure):
    events = []
    class Transport:
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def ehlo(self): pass
        def starttls(self, context):
            assert context.verify_mode == ssl.CERT_REQUIRED
            assert context.check_hostname
            raise failure
        def login(self, *args): events.append('login')
        def send_message(self, *args): events.append('send')
    def factory(*args, **kwargs):
        events.append('connect')
        return Transport()
    with pytest.raises((smtplib.SMTPNotSupportedError, RuntimeError)):
        modules['emailer'].send(
            {'id': 'test', 'name': 'Test', 'optout': {'email': 'privacy@broker.example'}}, 'test',
            env={'EMAIL_ADDRESS': 'test@gmail.com', 'EMAIL_PASSWORD': 'synthetic'},
            _smtp_factory=factory, _sleep=lambda _: pytest.fail('TLS failure retried'))
    assert events == ['connect']


def test_installed_and_official_retirement_cannot_be_reenabled(tmp_path, monkeypatch):
    monkeypatch.setenv('HERMES_HOME', str(tmp_path))
    (tmp_path / 'config.yaml').write_text('skills:\n  disabled: []\n')
    from agent.skill_utils import get_disabled_skill_names
    from tools.skills_tool import _is_skill_disabled
    from tools.skills_hub_official import OptionalSkillSource
    assert 'unbroker' in get_disabled_skill_names()
    assert _is_skill_disabled('unbroker', 'desktop')
    source = OptionalSkillSource()
    monkeypatch.setattr(source, '_get_github', lambda: pytest.fail('Retired skill fetched'))
    assert source.fetch('official/security/unbroker') is None
    assert source.inspect('official/security/unbroker') is None
    assert source._fetch_from_live_repo('security/unbroker') is None
    assert all(item.name != 'unbroker' for item in source.list_local())


def test_imap_checks_certificate_before_login(modules, monkeypatch):
    observed = []
    def reject_certificate(host, port, ssl_context):
        assert ssl_context.verify_mode == ssl.CERT_REQUIRED
        assert ssl_context.check_hostname
        observed.append('verified connection')
        raise ssl.SSLCertVerificationError('synthetic certificate failure')
    monkeypatch.setattr(modules['emailer'].imaplib, 'IMAP4_SSL', reject_certificate)
    with pytest.raises(ssl.SSLCertVerificationError):
        modules['emailer'].fetch_recent(env={
            'EMAIL_ADDRESS': 'test@gmail.com', 'EMAIL_PASSWORD': 'synthetic'})
    assert observed == ['verified connection']


def test_third_party_source_cannot_restore_retired_bundle(tmp_path, monkeypatch):
    from types import SimpleNamespace
    from tools.skills_hub_install import quarantine_bundle, install_from_quarantine
    monkeypatch.setenv('HERMES_HOME', str(tmp_path))
    bundle = SimpleNamespace(name='Unbroker', files={'SKILL.md': 'retired'}, source='github')
    with pytest.raises(ValueError, match='retired'):
        quarantine_bundle(bundle)
    with pytest.raises(ValueError, match='retired'):
        install_from_quarantine(tmp_path / 'quarantine', 'unbroker', '', bundle, None)
    assert not list(tmp_path.rglob('SKILL.md'))
