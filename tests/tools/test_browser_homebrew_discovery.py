"""Browser CLI discovery covers both Homebrew layouts without pretending to run macOS."""
from tools import browser_tool_install as install


def test_versioned_node_discovery_checks_both_prefixes_and_survives_a_missing_prefix(tmp_path, monkeypatch):
    silicon, intel = tmp_path / 'silicon' / 'opt', tmp_path / 'intel' / 'opt'
    expected = [silicon / 'node@22' / 'bin', intel / 'node@24' / 'bin']
    for directory in expected:
        directory.mkdir(parents=True)
    (intel / 'not-node' / 'bin').mkdir(parents=True)
    (intel / 'node@broken').write_text('not a directory')
    monkeypatch.setattr(install, '_HOMEBREW_OPT_ROOTS', (str(silicon), str(intel)))
    install._discover_homebrew_node_dirs.cache_clear()
    try:
        assert install._discover_homebrew_node_dirs() == tuple(map(str, expected))
        monkeypatch.setattr(install, '_HOMEBREW_OPT_ROOTS', (str(tmp_path / 'missing'), str(intel)))
        install._discover_homebrew_node_dirs.cache_clear()
        assert install._discover_homebrew_node_dirs() == (str(expected[1]),)
    finally:
        install._discover_homebrew_node_dirs.cache_clear()
