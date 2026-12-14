"""Real agent/SDK/compressor against the managed transport's size contract.

Only inference is scripted. This verifies bounded recovery, not summary quality.
"""
import copy
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from hermes_constants import reset_hermes_home_override, set_hermes_home_override


def test_large_history_recovers_after_413_without_losing_source(tmp_path):
    from run_agent import AIAgent

    calls = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def respond(self, status, payload, stream=False):
            if stream:
                payload = {**payload, 'object': 'chat.completion.chunk', 'created': 1,
                    'choices': [{'index': 0, 'delta': payload['choices'][0]['message'], 'finish_reason': 'stop'}]}
                data = ('data: ' + json.dumps(payload) + '\n\ndata: [DONE]\n\n').encode()
            else:
                data = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'text/event-stream' if stream else 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            self.respond(200, {'data': [{'id': 'managed-fixture', 'context_length': 256000}]})

        def do_POST(self):
            raw = self.rfile.read(int(self.headers['Content-Length']))
            request = json.loads(raw)
            oversized = len(raw) > 512000 or len(request['messages']) > 256
            oversized |= any(isinstance(m.get('content'), str) and len(m['content']) > 180000
                             for m in request['messages'])
            calls.append({'bytes': len(raw), 'status': 413 if oversized else 200})
            if oversized:
                self.respond(413, {'error': {'code': 'request_too_large', 'message': 'request_too_large'}})
                return
            self.respond(200, {'id': 'fixture', 'object': 'chat.completion', 'model': 'managed-fixture',
                'choices': [{'index': 0, 'message': {'role': 'assistant',
                    'content': 'Report ready. Approval remains pending. Do not deploy.'}, 'finish_reason': 'stop'}],
                'usage': {'prompt_tokens': 1000, 'completion_tokens': 15, 'total_tokens': 1015}},
                stream=request.get('stream', False))

    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f'http://127.0.0.1:{server.server_port}/v1'
    (tmp_path / 'config.yaml').write_text(
        'model:\n  context_length: 256000\nauxiliary:\n  compression:\n    provider: custom\n'
        f'    model: managed-fixture\n    base_url: {url}\n    api_key: synthetic-fixture\n', encoding='utf-8')
    token = set_hermes_home_override(tmp_path)
    agent = None
    history = []
    for index in range(12):
        history.extend([{'role': 'user', 'content': f'Requirement {index}: ' + 'project detail ' * 3100},
                        {'role': 'assistant', 'content': f'Recorded requirement {index}. Approval pending.'}])
    original = copy.deepcopy(history)
    try:
        agent = AIAgent(model='managed-fixture', provider='custom', base_url=url,
                        api_key='synthetic-fixture', enabled_toolsets=[], quiet_mode=True,
                        skip_context_files=True, skip_background_review=True, max_tokens=4096)
        result = agent.run_conversation('Finish the report. Do not deploy.', conversation_history=history)
        assert calls[0]['status'] == 413, calls
        assert 3 <= len(calls) <= 6, calls  # rejection, summary, successful retry; no unbounded loop
        assert all(call['status'] == 200 for call in calls[1:]), calls
        assert result['completed'] and not result.get('failed'), result
        assert 'Approval remains pending' in result['final_response']
        assert history == original
    finally:
        if agent is not None:
            agent.close()
        reset_hermes_home_override(token)
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)
