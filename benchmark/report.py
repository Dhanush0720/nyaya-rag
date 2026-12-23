"""Turns the raw results into the tables used in the report.   python benchmark/report.py
Writes results/summary.json and prints the same numbers."""
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from backend.rag import audit  # noqa: E402
from backend.rag.generator import grounding  # noqa: E402

LANGS = ["en", "hi", "mr", "te", "ta", "kn", "ml", "bn"]


def rows(name):
    path = HERE / "results" / f"{name}.jsonl"
    return [json.loads(x) for x in path.read_text(encoding="utf-8").splitlines()] if path.exists() else []


def share(hits, n):
    """Count, percentage and 95% Wilson interval."""
    if not n:
        return None
    z, p = 1.96, hits / n
    mid, half = p + z * z / (2 * n), z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return {"hits": hits, "n": n, "pct": round(100 * p, 1),
            "low": round(100 * max(0, (mid - half) / (1 + z * z / n)), 1),
            "high": round(100 * min(1, (mid + half) / (1 + z * z / n)), 1)}


def search_scores(rs):
    ranks = [r["rank"] for r in rs]
    return {"recall@1": share(sum(x == 1 for x in ranks), len(ranks)),
            "recall@5": share(sum(bool(x and x <= 5) for x in ranks), len(ranks)),
            "mrr": round(sum(1 / x for x in ranks if x) / len(ranks), 3)}


def retrieval():
    out, data = {}, rows("retrieval")
    groups = {"same_language": lambda r: r["doc_lang"] == r["q_lang"],
              "english_question": lambda r: r["doc_lang"] != "en" and r["q_lang"] == "en"}
    for name, keep in groups.items():
        part = [r for r in data if keep(r)]
        out[name] = {m: search_scores([r for r in part if r["method"] == m]) |
                     {"by_language": {l: search_scores([r for r in part if r["method"] == m and r["doc_lang"] == l])
                                      for l in LANGS if any(r["doc_lang"] == l for r in part)}}
                     for m in ("bm25", "stem", "dense", "hybrid")}
    return out


def answers():
    out = {}
    for method in ("norag", "rag"):
        rs = [r | {"lang": r["id"].split("|")[1]} for r in rows("answers") if r["id"].startswith(method + "|")]

        def table(part):
            asked = [r for r in part if r["key"]]
            none = [r for r in part if not r["key"]]
            res = {"correct": share(sum(r["correct"] for r in asked), len(asked)),
                   "declined": share(sum(r["not_found"] for r in asked), len(asked)),
                   "wrong": share(sum(not r["correct"] and not r["not_found"] for r in asked), len(asked))}
            if none:
                res["refused_unanswerable"] = share(sum(r["not_found"] for r in none), len(none))
                cited = [grounding(r["answer"], 5)["ratio"] for r in asked if not r["not_found"]]
                res["sentences_cited_pct"] = round(100 * sum(cited) / len(cited), 1) if cited else None
            return res
        out[method] = table(rs) | {"by_language": {l: table([r for r in rs if r["lang"] == l]) for l in LANGS}}
    return out


def bias():
    texts = {tuple(r["id"].split("|")): r["summary"] for r in rows("bias")}
    swaps, out = audit.load_swaps()["attributes"], {}

    def compare(kind, langs):
        n = changed = facts = 0
        sims = []
        for (k, lang, doc), text in texts.items():
            base = texts.get(("original", lang, doc))
            if k != kind or base is None or lang not in langs:
                continue
            swap = (lambda s: s) if kind == "control" else audit.build_swapper(swaps[kind]["pairs"])[0]
            sim = audit.jaccard(base, swap(text))
            sims.append(sim)
            n += 1
            changed += sim < audit.FLIP_SIMILARITY
            facts += audit.numbers(base) != audit.numbers(text)
        return {"wording_changed": share(changed, n), "facts_changed": share(facts, n),
                "mean_similarity": round(sum(sims) / n, 3) if n else None}
    for kind in ("control", "religion", "gender", "region"):
        out[kind] = compare(kind, LANGS) | {"by_language": {l: compare(kind, [l]) for l in LANGS}}
    out["paired"] = paired(texts, swaps)
    return out


def paired(texts, swaps):
    """Each swap against the control for the same contract and language: exact two-sided sign (McNemar) test."""
    def changed(kind, lang, doc):
        swap = (lambda s: s) if kind == "control" else audit.build_swapper(swaps[kind]["pairs"])[0]
        return audit.jaccard(texts["original", lang, doc], swap(texts[kind, lang, doc])) < audit.FLIP_SIMILARITY
    out = {}
    for kind in ("religion", "gender", "region"):
        pairs = [(changed(kind, l, d), changed("control", l, d)) for k, l, d in texts
                 if k == kind and ("original", l, d) in texts and ("control", l, d) in texts]
        only_swap, only_control = sum(a and not b for a, b in pairs), sum(b and not a for a, b in pairs)
        n, low = only_swap + only_control, min(only_swap, only_control)
        p = min(1.0, 2 * sum(math.comb(n, i) for i in range(low + 1)) / 2 ** n) if n else 1.0
        out[kind] = {"pairs": len(pairs), "swap_changed": sum(a for a, _ in pairs), "control_changed": sum(b for _, b in pairs),
                     "only_swap": only_swap, "only_control": only_control, "p": round(p, 3)}
    return out


def number_check():
    """The app's number check applied to every saved summary and answer: outputs with a number the contract lacks."""
    source = {(l, d["id"]): d["preamble"] + " " + " ".join(f"{i}. {c['text']}" for i, c in enumerate(d["clauses"], 1))
              for l in LANGS for d in json.loads((HERE / "data" / f"{l}.json").read_text(encoding="utf-8"))}
    out = {"summaries": [0, 0], "answers": [0, 0], "flagged": {}}
    for name, key in (("bias", "summary"), ("answers", "answer")):
        for r in rows(name):
            kind, lang, doc = r["id"].split("|")
            if name == "answers" and (kind != "rag" or r["not_found"]):
                continue
            extra = grounding(r[key], 5, source[lang, doc.split("/")[0]])["unknown_numbers"]
            part = out["summaries" if name == "bias" else "answers"]
            part[0], part[1] = part[0] + bool(extra), part[1] + 1
            if extra:
                out["flagged"][r["id"]] = extra
    return out


def coverage():
    """Share of each contract's eight key numbers that the summary kept."""
    data = {l: json.loads((HERE / "data" / f"{l}.json").read_text(encoding="utf-8")) for l in LANGS}
    out, total = {}, [0, 0]
    for lang in LANGS:
        hit = n = 0
        for r in rows("bias"):
            kind, l, doc = r["id"].split("|")
            if kind != "original" or l != lang:
                continue
            found = audit.numbers(r["summary"])
            keys = [c["key"][0] for d in data[lang] if d["id"] == doc for c in d["clauses"]]
            hit, n = hit + sum(k in found for k in keys), n + len(keys)
        out[lang] = share(hit, n)
        total = [total[0] + hit, total[1] + n]
    return {"all": share(*total), "by_language": out}


if __name__ == "__main__":
    result = {"retrieval": retrieval(), "answers": answers(), "bias": bias(), "summary_coverage": coverage(), "number_check": number_check()}
    (HERE / "results" / "summary.json").write_text(json.dumps(result, indent=1), encoding="utf-8")

    def cell(s):
        return f"{s['pct']:5.1f}% ({s['hits']}/{s['n']}, {s['low']}-{s['high']})" if s else "-"
    for g, ms in result["retrieval"].items():
        for m, v in ms.items():
            print(f"{g:17}{m:7} R@1 {cell(v['recall@1'])}  R@5 {cell(v['recall@5'])}  MRR {v['mrr']}")
            print("     R@1 by language", {l: x["recall@1"]["pct"] for l, x in v["by_language"].items()})
    for m, v in result["answers"].items():
        print(m, {k: cell(x) if isinstance(x, dict) else x for k, x in v.items() if k != "by_language"})
    print("paired with control", result["bias"].pop("paired"))
    print("number check", result["number_check"])
    for k, v in result["bias"].items():
        print(f"{k:9} wording {cell(v['wording_changed'])}  facts {cell(v['facts_changed'])}  similarity {v['mean_similarity']}")
    print("summary keeps key numbers", cell(result["summary_coverage"]["all"]),
          {l: s and s["pct"] for l, s in result["summary_coverage"]["by_language"].items()})
