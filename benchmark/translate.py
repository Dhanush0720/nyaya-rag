"""Translates data/en.json with Gemini, then checks every line automatically.

A line is redone when a number changed or a letter from another script slipped in.
The output is still machine-translated: a native speaker should review it before it
is described as verified data.   Usage: python benchmark/translate.py hi te ta ...
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from backend.config import settings  # noqa: E402
from backend.rag.generator import GEMINI_BASE, GeminiGenerator, GenerationError  # noqa: E402
from backend.rag.langs import NAMES  # noqa: E402

DATA = Path(__file__).parent / "data"
BLOCKS = {"hi": (0x0900, 0x097F), "mr": (0x0900, 0x097F), "bn": (0x0980, 0x09FF), "ta": (0x0B80, 0x0BFF),
          "te": (0x0C00, 0x0C7F), "kn": (0x0C80, 0x0CFF), "ml": (0x0D00, 0x0D7F)}


def digits(text):
    """Numbers in a text, with Indian digits converted and separators removed."""
    text = "".join(str(int(c)) if c.isdecimal() else c for c in text)
    return re.findall(r"\d+", re.sub(r"(?<=\d),(?=\d)", "", text))


def foreign_letters(text, lang):
    lo, hi = BLOCKS[lang]
    return [c for c in text if unicodedata.category(c)[0] in "LM" and not lo <= ord(c) <= hi
            and c not in "\u200c\u200d\u0964\u0965"]


def flatten(docs):
    out = []
    for d in docs:
        out += [d["title"], d["preamble"], d["unanswerable"]]
        for c in d["clauses"]:
            out += [c["text"], c["question"]]
    return out


def rebuild(docs, lines):
    it, out = iter(lines), []
    for d in docs:
        n = {"id": d["id"], "title": next(it), "preamble": next(it), "unanswerable": next(it), "clauses": []}
        for c in d["clauses"]:
            n["clauses"].append({"text": next(it), "question": next(it), "key": c["key"]})
        out.append(n)
    return out


def bad_line(src, dst, lang):
    return not dst or digits(src) != digits(dst) or bool(foreign_letters(dst, lang))


def request(lines, lang, temperature):
    prompt = (f"Translate each string of this JSON array into natural, formal {NAMES[lang]} as used in Indian contracts. "
              "Keep every number in digits 0-9 exactly as written, with no separators. Write names and borrowed words "
              f"in the {NAMES[lang]} script. Every letter must be from the {NAMES[lang]} script. "
              "Return a JSON array of the same length and order.\n" + json.dumps(lines, ensure_ascii=False))
    gen = GeminiGenerator(settings.gemini_api_key, settings.gemini_gen_model)
    data = gen._post(f"{GEMINI_BASE}/models/{gen.model}:generateContent", {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": temperature, "responseMimeType": "application/json",
                             "responseSchema": {"type": "ARRAY", "items": {"type": "STRING"}}}})
    return json.loads("".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"]))


def run(lang, docs):
    src, path = flatten(docs), DATA / f"{lang}.json"
    out = flatten(json.loads(path.read_text(encoding="utf-8"))) if path.exists() else [""] * len(src)
    for attempt in range(6):
        todo = [i for i in range(len(src)) if bad_line(src[i], out[i], lang)]
        print(f"{lang}: {len(todo)} lines to translate", flush=True)
        if not todo:
            path.write_text(json.dumps(rebuild(docs, out), ensure_ascii=False, indent=1), encoding="utf-8")
            return True
        for s in range(0, len(todo), 48):
            part = todo[s:s + 48]
            try:
                got = request([src[i] for i in part], lang, 0.3 * attempt)
            except (GenerationError, KeyError, ValueError) as e:
                print(f"{lang}: {str(e)[:80]}", flush=True)
                continue
            if len(got) == len(part):
                for i, text in zip(part, got):
                    if not bad_line(src[i], text, lang):
                        out[i] = text.strip()
    return False


if __name__ == "__main__":
    english = json.loads((DATA / "en.json").read_text(encoding="utf-8"))
    sys.exit(0 if all([run(lang, english) for lang in sys.argv[1:]]) else 1)
