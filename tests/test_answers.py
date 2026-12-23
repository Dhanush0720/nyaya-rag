"""Summaries never invite NOT_FOUND, answers ask for the chosen language, and
failed summaries stay out of the grounding score."""
import pytest

from backend.rag import pipeline
from backend.rag.embeddings import LocalEmbedder
from backend.rag.generator import GeminiGenerator, is_not_found
from backend.repo import MemoryRepo


class Resp:
    status_code, text = 200, ""

    def __init__(self, answer):
        self.answer = answer

    def json(self):
        return {"candidates": [{"content": {"parts": [{"text": self.answer}]}}]}


class Session:
    def __init__(self, answer):
        self.answer, self.bodies = answer, []

    def post(self, url, headers=None, json=None, timeout=None):
        self.bodies.append(json)
        return Resp(self.answer)


def setup(answer):
    repo, emb, session = MemoryRepo(), LocalEmbedder(), Session(answer)
    doc = pipeline.ingest(repo, emb, "u", "Rent", "1. The tenant pays rent monthly.\n2. The deposit is refunded.")
    return repo, emb, GeminiGenerator("KEY", session=session), session, doc["id"]


def test_only_questions_may_answer_not_found():
    repo, emb, gen, session, doc = setup("Rent is monthly [1].")
    pipeline.summarize(repo, emb, gen, "u", doc, "hi")
    pipeline.review(repo, emb, gen, "u", doc, "hi")
    pipeline.ask(repo, emb, gen, "u", doc, "When is rent paid?", "hi")
    systems = [b["systemInstruction"]["parts"][0]["text"] for b in session.bodies]
    assert ["NOT_FOUND" in s for s in systems] == [False, False, True]
    for body, system in zip(session.bodies, systems):
        assert "Hindi" in system
        assert "Hindi" in body["contents"][0]["parts"][0]["text"].splitlines()[-1]


def test_failed_summary_does_not_lower_the_grounding_score():
    repo, emb, gen, session, doc = setup("Rent is monthly [1].")
    pipeline.summarize(repo, emb, gen, "u", doc, "en")
    session.answer = "NOT_FOUND"
    assert pipeline.summarize(repo, emb, gen, "u", doc, "en")["not_found"]
    stats = pipeline.stats(repo, "u")
    assert stats["summaries"] == 1 and stats["grounded_pct"] == 100


@pytest.mark.parametrize("text,expected", [
    ("NOT_FOUND", True), (" NOT_FOUND.\n", True), ("Rent is due [1].", False), ("", False)])
def test_is_not_found(text, expected):
    assert is_not_found(text) is expected
