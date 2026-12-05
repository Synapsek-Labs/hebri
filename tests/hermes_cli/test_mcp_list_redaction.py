def test_mcp_list_hides_credentials_before_truncation(monkeypatch, capsys):
    from hermes_cli import mcp_config
    monkeypatch.setattr(mcp_config, '_get_mcp_servers', lambda: {
        'remote': {'url': 'https://username:secretpw@api.example/mcp?api_key=secretquery'},
        'local': {'command': 'worker', 'args': ['--api-key', 'secretarg']},
    })
    mcp_config.cmd_mcp_list()
    output = capsys.readouterr().out
    for secret in ('secretpw', 'secretquery', 'secretarg'):
        assert secret not in output
    assert 'remote' in output and 'local' in output
