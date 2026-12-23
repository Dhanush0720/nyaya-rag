CLEARARTHAM
Multilingual legal document summarization and review with RAG and bias auditing

Student : Sudarshanam Dhanush, B.Tech AIML
Guide   : Maneesha L L S
College : Ramachandra College of Engineering, 2026-27
Code    : https://github.com/Dhanush0720/nyaya-rag

RUN
1. Install Python 3.12.
2. python -m venv .venv
3. .venv\Scripts\activate
4. pip install -r requirements.txt
5. copy .env.example .env      (then type in the MongoDB and Gemini keys)
6. uvicorn backend.main:app
7. Open http://localhost:8000

TEST
python -m pytest -q

FOLDERS
backend    server, search, answers, bias audit
frontend   screens in 8 languages
tests      automatic tests
benchmark  test set, experiments and results
docs       project report and presentation

README.md has the full guide, including how to put the app on Render.
