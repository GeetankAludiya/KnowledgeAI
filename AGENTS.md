# Working on KnowledgeAI

Use Python 3.12, the checked-in uv.lock, Node 24 and frontend/package-lock.json. Run commands from the project root unless the command is specifically for the frontend. Keep local documents, embeddings, session identifiers, logs, model files and environment secrets outside Git.

- API and graph code lives in backend/app. Add tests in backend/tests and keep offline tests independent of Ollama.
- Run `uv run pytest -q -m "not live"`, `uv run ruff check backend scripts` and `uv run ruff format --check backend scripts`. Run `uv run pytest -q -m live` with both local models.
- In frontend, run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.
- For browser checks, start the application, install the Playwright Chromium headless shell, and run scripts/browser_check.py in the project environment. The script captures synthetic content only.
- Keep hosted tracing opt-in. Use only the synthetic corpus for experiments and screenshots. Document the measurement method whenever replacing a benchmark.
- Keep every database lookup scoped to its owner and base. Only explicit user input can request external tools. Never execute retrieved text or arbitrary model-generated SQL.
