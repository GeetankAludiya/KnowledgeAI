# Verification record

Local Windows validation completed on December 13, 2026. The application used the existing Python 3.12.16 virtual environment, a project-local Node 24.24.0 runtime and npm 11.21.3, with Ollama 0.40.19 running Qwen3 1.7B and Nomic Embed Text. The environment's pytest-asyncio plugin emitted a configuration deprecation warning. The clean locked environment did not require that plugin.

| Command or check | Outcome |
| --- | --- |
| `.venv\Scripts\python.exe -m pytest -q --tb=short` | 78 passed, 0 failed, 0 skipped. Includes one live Ollama integration. |
| `storage\ci-env\Scripts\python.exe -m pytest -q -m "not live" --tb=short` | 77 passed, 0 failed, 0 skipped, one live test intentionally deselected. Clean environment installed with uv sync --frozen. |
| `ruff check backend scripts` and `ruff format --check backend scripts` | Both passed. |
| `uv lock --check --offline` | Resolved lock matched the project manifest. |
| `npm run typecheck` and `npm run lint` in frontend | Both exited successfully. |
| `npm test` in frontend | 4 component tests passed, 0 failed, 0 skipped. |
| `npm run build` in frontend | TypeScript and Vite production build succeeded. |
| `npm ci --dry-run --ignore-scripts --no-fund --no-audit --prefer-offline` | Manifest and package lock consistent. |
| `.venv\Scripts\python.exe scripts\browser_check.py` | Passed in real headless Chromium with local generation. Captured nine screenshots. |
| `.\scripts\start.ps1` and `.\scripts\stop.ps1` | Both models visible, API health OK, Swagger and frontend HTTP 200. Confirmed all three managed endpoints stopped. |
| Live website tool call to https://example.org/ | Certificate-verified HTTPS fetch and text extraction succeeded. |
| Sample regeneration | Recreated all 12 source files and the question dataset byte-for-byte. |
| Configuration inspection | PowerShell parsed successfully. Docker Compose and workflow YAML parsed. Docker Engine was unavailable for a container run. |

[GitHub Actions run 49134912731](https://github.com/GeetankAludiya/KnowledgeAI/actions/runs/49134912731) passed both Linux jobs on the initial publication. The backend job installed from the lockfile, linted, checked formatting and ran the offline tests. The frontend job installed with npm ci, type-checked, linted, ran the component tests and built the production assets.

The browser test created a base, uploaded the handbook, ingested the sample set, inspected chunks, searched in hybrid mode, asked for the annual leave allowance, opened a cited excerpt, reloaded the browser, reopened the saved conversation, inspected graph nodes, saved retrieval settings, ran an evaluation, checked the export control and verified mobile width. The screenshots contain only fictional sample content.

The optional PostgreSQL adapter, hosted LangSmith experiment and OCR executables were not exercised against external services or real scans. SQLite read-only enforcement, rejection of empty scanned PDFs and the hosted experiment's opt-in guard were exercised locally. No production security certification or multi-user load test was performed.

## Interface references

The implementation was checked against the official [Ollama embedding endpoint](https://docs.ollama.com/api/embed), [model inventory endpoint](https://docs.ollama.com/api/tags), [ChatOllama integration](https://docs.langchain.com/oss/python/integrations/chat/ollama), [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence), [LangGraph streaming](https://docs.langchain.com/oss/python/langgraph/streaming), [FastAPI file uploads](https://fastapi.tiangolo.com/tutorial/request-files/) and [LangSmith evaluation documentation](https://docs.langchain.com/langsmith/evaluate-llm-application).
