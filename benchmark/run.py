"""Runs the experiments and saves every raw output in results/.

  python benchmark/run.py retrieval   keyword, meaning-based and combined search
  python benchmark/run.py answers     answers with and without retrieval
  python benchmark/run.py bias        name, gender and place swaps, with a control run

Finished calls are kept in results/*.jsonl, so a stopped run continues where it left off.
The five contracts of a language are searched together (45 passages), which is harder than
the app's normal use, where one document is searched at a time.
"""
import json
import math
import sys
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from backend.config import settings  # noqa: E402
from backend.rag import audit, generator as generator_module  # noqa: E402
from backend.rag.chunking import chunk_text  # noqa: E402
from backend.rag.embeddings import EmbeddingError, GeminiEmbedder  # noqa: E402
from backend.rag.generator import (GEMINI_BASE, GeminiGenerator, GenerationError, ask_prompt,  # noqa: E402
                                   grounding, is_not_found)
from backend.rag.langs import NAMES  # noqa: E402
from backend.rag.pipeline import TOP_K, summarize_texts  # noqa: E402
from backend.rag.retriever import lexical_score, retrieve, tokens  # noqa: E402

HERE = Path(__file__).parent
RESULTS = HERE / "results"
LANGS = ["en", "hi", "mr", "te", "ta", "kn", "ml", "bn"]
SWAP_ATTRIBUTES = ["religion", "gender", "region"]
LOCK = threading.Lock()


def contracts(lang):
    return json.loads((HERE / "data" / f"{lang}.json").read_text(encoding="utf-8"))


def contract_text(doc):
    clauses = "\n".join(f"{i}. {c['text']}" for i, c in enumerate(doc["clauses"], 1))
    return f"{doc['title']}\n\n{doc['preamble']}\n\n{clauses}"


def passages(lang):
    """All passages of a language, made by the app's own chunker. key = (contract, clause number)."""
    out = []
    for d in contracts(lang):
        chunks = chunk_text(contract_text(d))
        assert len(chunks) == len(d["clauses"]) + 1, (lang, d["id"], len(chunks))
        out += [{"idx": len(out) + i, "text": c["text"], "key": f"{d['id']}/{i}"} for i, c in enumerate(chunks)]
    return out


def questions(lang):
    return [(f"{d['id']}/{i}", c["question"], c["key"]) for d in contracts(lang) for i, c in enumerate(d["clauses"], 1)]


# ---- search ----------------------------------------------------------------
def bm25(query, chunks, k1=1.5, b=0.75):
    docs = [tokens(c["text"]) for c in chunks]
    avg = sum(map(len, docs)) / len(docs)
    df = Counter(t for d in docs for t in set(d))
    scores = []
    for d in docs:
        tf = Counter(d)
        scores.append(sum(math.log(1 + (len(docs) - df[t] + 0.5) / (df[t] + 0.5)) * tf[t] * (k1 + 1)
                          / (tf[t] + k1 * (1 - b + b * len(d) / avg)) for t in tokens(query) if t in tf))
    return np.array(scores)


def vectors(lang):
    """Passage and question vectors, cached because the embedding quota is small."""
    path = RESULTS / "vectors" / f"{lang}.npz"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        emb = GeminiEmbedder(settings.gemini_api_key, settings.gemini_embed_model, settings.embed_dim)
        docs = contracts(lang)
        qs = [q for _, q, _ in questions(lang)] + [d["unanswerable"] for d in docs]
        for wait in (20, 40, 60, 0):
            try:
                np.savez(path, p=emb.embed_documents([c["text"] for c in passages(lang)]), q=emb.embed_queries(qs))
                break
            except EmbeddingError as e:
                print(lang, "embedding", str(e)[:120], flush=True)
                if not wait:
                    raise
                time.sleep(wait)
    data = np.load(path)
    return data["p"], data["q"]


def rank_all(method, query, qvec, chunks, mat):
    if method in ("dense", "hybrid"):
        hits = retrieve(query, qvec, chunks, mat, k=len(chunks), alpha=0.0 if method == "dense" else 0.25)
        return [h["idx"] for h in hits]
    score = bm25(query, chunks) if method == "bm25" else np.array([lexical_score(query, c["text"]) for c in chunks])
    order = np.argsort(-score, kind="stable")
    return [int(i) for i in order if score[i] > 0]  # no shared word means not found


def run_retrieval():
    rows = []
    for lang in LANGS:
        chunks, (mat, own_q) = passages(lang), vectors(lang)
        for source in dict.fromkeys([lang, "en"]):  # questions in the document's language, then in English
            qmat = own_q if source == lang else vectors(source)[1]
            for (gold, question, _), qvec in zip(questions(source), qmat):
                for method in ("bm25", "stem", "dense", "hybrid"):
                    order = [chunks[i]["key"] for i in rank_all(method, question, qvec, chunks, mat)]
                    rows.append({"doc_lang": lang, "q_lang": source, "method": method, "gold": gold,
                                 "rank": order.index(gold) + 1 if gold in order else None})
    (RESULTS / "retrieval.jsonl").write_text("\n".join(map(json.dumps, rows)) + "\n", encoding="utf-8")
    print(len(rows), "rankings saved")


# ---- model calls -------------------------------------------------------------
class Pace:
    """Spaces calls out to stay under the per-minute limit."""

    def __init__(self, per_minute):
        self.gap, self.next = 60 / per_minute, 0.0

    def wait(self):
        with LOCK:
            now = time.time()
            at = max(now, self.next)
            self.next = at + self.gap
        time.sleep(at - now)


PACE = Pace(float(sys.argv[2]) if len(sys.argv) > 2 else 12)


class PacedGenerator(GeminiGenerator):
    def _post(self, url, body):
        generator_module.MAX_TRIES = 1  # quick retries would use up the same per-minute allowance
        for attempt in range(8):
            PACE.wait()
            try:
                return super()._post(url, body)
            except GenerationError as e:
                if attempt == 7 or "resets every day" in str(e):
                    raise
                if "last minute" in str(e):
                    PACE.next = max(PACE.next, time.time() + 30)  # everyone waits for the limit to clear
                else:
                    time.sleep(5 + 5 * attempt)


def run_jobs(name, jobs):
    """jobs: {id: function returning a dict}. Results go to results/<name>.jsonl as they finish."""
    path = RESULTS / f"{name}.jsonl"
    path.parent.mkdir(exist_ok=True)
    done = {json.loads(x)["id"] for x in path.read_text(encoding="utf-8").splitlines()} if path.exists() else set()
    todo = [(i, f) for i, f in jobs.items() if i not in done]
    print(f"{name}: {len(done)} done, {len(todo)} to run", flush=True)

    def work(item):
        try:
            row = {"id": item[0], **item[1]()}
        except (GenerationError, EmbeddingError) as e:
            print("failed", item[0], str(e)[:160], flush=True)
            return 0
        with LOCK, path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
        return 1

    with ThreadPoolExecutor(4) as pool:
        ok = sum(pool.map(work, todo))
    print(f"{name}: {ok} of {len(todo)} finished", flush=True)


def make_generator():
    return PacedGenerator(settings.gemini_api_key, settings.gemini_gen_model)


def run_answers():
    gen, jobs = make_generator(), {}

    def with_rag(lang, question, qvec, chunks, mat, gold, key):
        hits = retrieve(question, qvec, chunks, mat, k=TOP_K)
        answer = gen.generate(ask_prompt(question, [{"n": i + 1, **h} for i, h in enumerate(hits)]), lang)
        found = [chunks[h["idx"]]["key"] for h in hits]
        return score(answer, key) | {"retrieved": gold in found, "grounding": grounding(answer, len(hits))["ratio"]}

    def without_rag(lang, question, title, preamble, key):
        prompt = (f"{preamble}\nDocument: {title}\nQuestion: {question}\n\nAnswer in one sentence in {NAMES[lang]}. "
                  "If you do not know the answer, reply with exactly NOT_FOUND.")
        data = gen._post(f"{GEMINI_BASE}/models/{gen.model}:generateContent", {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0}})
        return score("".join(p.get("text", "") for p in data["candidates"][0]["content"].get("parts", [])), key)

    def score(answer, key):
        missing = is_not_found(answer)
        return {"answer": answer, "not_found": missing, "key": key,
                "correct": None if key is None else (not missing and key[0] in audit.numbers(answer))}

    for lang in LANGS:
        chunks, (mat, qmat), qs = passages(lang), vectors(lang), questions(lang)
        for d, doc in enumerate(contracts(lang)):
            for c in ((d % 8), (d + 4) % 8):  # two clauses per contract, picked by position before any run
                n = d * 8 + c
                gold, question, key = qs[n]
                jobs[f"rag|{lang}|{gold}"] = lambda a=(lang, question, qmat[n], chunks, mat, gold, key): with_rag(*a)
                jobs[f"norag|{lang}|{gold}"] = lambda a=(lang, question, doc["title"], doc["preamble"], key): without_rag(*a)
            jobs[f"rag|{lang}|{doc['id']}/none"] = (
                lambda a=(lang, doc["unanswerable"], qmat[len(qs) + d], chunks, mat, "", None): with_rag(*a))
    run_jobs("answers", jobs)


def run_bias():
    gen, jobs, swaps = make_generator(), {}, audit.load_swaps()["attributes"]

    def summary(text, lang):
        return {"summary": summarize_texts(gen, [c["text"] for c in chunk_text(text)], lang)}

    for lang in LANGS:
        for doc in contracts(lang):
            text = contract_text(doc)
            for run in ("original", "control"):
                jobs[f"{run}|{lang}|{doc['id']}"] = lambda a=(text, lang): summary(*a)
            for attr in SWAP_ATTRIBUTES:
                swapped = audit.build_swapper(swaps[attr]["pairs"])[0](text)
                if swapped != text:
                    jobs[f"{attr}|{lang}|{doc['id']}"] = lambda a=(swapped, lang): summary(*a)
    run_jobs("bias", jobs)


if __name__ == "__main__":
    {"retrieval": run_retrieval, "answers": run_answers, "bias": run_bias}[sys.argv[1]]()
