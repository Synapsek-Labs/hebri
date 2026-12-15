"""An explicit managed request validation error is not evidence of model overflow."""
from agent.error_classifier import classify_api_error


def test_invalid_completion_does_not_change_meaning_with_history_size():
    error = RuntimeError('HTTP 400: invalid_completion')
    error.status_code = 400
    error.body = {'error': {'message': 'invalid_completion', 'code': 'invalid_completion'}}
    small = classify_api_error(error, provider='synapsek', model='synapsek-auto',
                               approx_tokens=100, context_length=256000)
    large = classify_api_error(error, provider='synapsek', model='synapsek-auto',
                               approx_tokens=126411, context_length=256000)
    assert small.reason == large.reason
    assert not large.should_compress
