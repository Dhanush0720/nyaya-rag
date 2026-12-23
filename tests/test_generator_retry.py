"""Answer generation retries temporary Gemini errors, offline."""
import pytest
import requests

from backend.rag import generator as g


class Resp:
    def __init__(self, status):
        self.status_code, self.text = status, "error"

    def json(self):
        return {"candidates": [{"content": {"parts": [{"text": "ok [1]"}]}}]}


class Session:
    def __init__(self, *results):
        self.results, self.calls = list(results), 0

    def post(self, *args, **kwargs):
        self.calls += 1
        r = self.results.pop(0)
        if isinstance(r, Exception):
            raise r
        return Resp(r)


@pytest.fixture
def waits(monkeypatch):
    out = []
    monkeypatch.setattr(g.time, "sleep", out.append)
    return out


def test_retries_until_success(waits):
    s = Session(503, 429, 200)
    assert g.GeminiGenerator("KEY", session=s).generate("x") == "ok [1]"
    assert s.calls == 3 and waits == [1.5, 3.0]


@pytest.mark.parametrize("results,calls,message", [
    ((503, 503, 503), 3, "busy"),
    ((401,), 1, "401"),
    ((requests.ReadTimeout(),), 1, "Could not reach"),
])
def test_gives_up_with_a_clear_error(waits, results, calls, message):
    s = Session(*results)
    with pytest.raises(g.GenerationError, match=message):
        g.GeminiGenerator("KEY", session=s).generate("x")
    assert s.calls == calls and len(waits) == calls - 1
