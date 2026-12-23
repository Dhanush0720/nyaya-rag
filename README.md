# ClearArtham

A web app that reads a legal document in an Indian language, answers questions about it in the language you choose,
and shows the clause behind every sentence. It also checks whether a summary changes when only a person's name,
gender words or city changes.

Final-year B.Tech project (AIML), Ramachandra College of Engineering.

| | |
|---|---|
| Server | Python 3.12, FastAPI |
| Storage | MongoDB Atlas |
| Models | Gemini embedding model and Gemini text model |
| Screens | Plain HTML, CSS and JavaScript in 8 languages |

## Run it on your computer

```bash
python -m venv .venv
.venv\Scripts\activate            # Linux and macOS: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env            # Linux and macOS: cp .env.example .env
python -m pytest -q               # works offline, needs no keys
uvicorn backend.main:app
```

Open http://localhost:8000.

Fill in `.env` before starting:

- `MONGODB_URI`: Atlas > Connect > Drivers. Add your IP address under Network Access.
- `GEMINI_API_KEY`: https://aistudio.google.com/apikey
- `JWT_SECRET`: any long random string.
- `SMTP_USER` and `SMTP_PASSWORD`: only for "Forgot password" emails. Gmail needs an
  [app password](https://myaccount.google.com/apppasswords).

Without the first three the app still starts, keeps data in memory only, and says so on the screen.
`python scripts/check_live.py` tests your real Atlas and Gemini settings.

## Put it on Render

1. In Render choose **New > Blueprint** and pick this repository. Render reads `render.yaml`.
2. Type in `MONGODB_URI`, `GEMINI_API_KEY`, `BREVO_API_KEY` and `SMTP_FROM` when asked.
   `JWT_SECRET` is created for you.
3. In Atlas > Network Access, allow Render's outbound addresses (listed on the service's **Connect** menu).

Render's free plan blocks the email ports, so reset codes go through Brevo's web API there. Create a free account at
brevo.com, verify your sender address, and use that address as `SMTP_FROM`. The rest of the app works without it.
A free Render service sleeps when nobody uses it, so the first page can take about a minute to open.

## How it works

1. The text of a `.txt`, `.pdf` or `.docx` file is split at its clause numbers.
2. Each clause becomes a vector of 768 numbers and is saved with its owner's id.
3. A question is compared with every clause of that document. The best five are chosen by meaning (75%) and shared words (25%).
4. Gemini gets only those five clauses. It must give a clause number after each sentence, or reply that the answer is missing.
5. Clicking a number marks that clause on the document.

The bias audit swaps names, gender words or cities, summarizes both versions and compares them. It also summarizes the
unchanged document twice, because the model rewords a little every time. A swap is marked for review only when it changes
more than that ordinary rewording.

## Test set and results

`benchmark/` has five made-up contracts in eight languages with the same clauses and questions in each.

```bash
python benchmark/run.py retrieval     # search methods
python benchmark/run.py answers 12    # with and without the document; 12 model calls a minute
python benchmark/run.py bias 12       # swap test
python benchmark/report.py            # prints the tables
```

The runs continue where they stopped. Results are in `benchmark/results/`.
The translations were made by Gemini and checked by a program for numbers and script. `benchmark/translation_review.xlsx`
is for speakers of each language to check them.

## Report and slides

- [Project report](docs/Nyaya_RAG_Project_Report.pdf) ([Word](docs/Nyaya_RAG_Project_Report.docx))
- [Presentation](docs/Nyaya_RAG_Presentation.pptx)

## Limits

- Scanned PDFs and photos are not supported.
- The test set is small and made up; real contracts are longer and harder.
- The audit is a first check, not proof of fairness. The caste list in `backend/audit_swaps.json` is empty on purpose
  until a guide or subject expert approves the terms.
- The screen translations were made by machine and need checking by native speakers.
- This is a reading aid, not legal advice.
