# Installation and startup

## Windows 11

Use a PowerShell terminal in the checkout. The supported setup uses Python 3.12, uv, Node 24 LTS with npm, Git and Ollama. Install missing prerequisites from [Astral](https://docs.astral.sh/uv/getting-started/installation/), [Node.js](https://nodejs.org/en/download), [Git](https://git-scm.com/download/win) and [Ollama](https://ollama.com/download/windows). The launch scripts also recognize a portable Node runtime in `storage/tools/node`.

```powershell
uv python install 3.12
.\scripts\setup.ps1
.\scripts\start.ps1
```

Setup copies .env.example only when .env is absent, installs the locked environment with uv, performs npm ci and calls setup_models.ps1. Use `-SkipModels` for an offline build with cached dependencies. On the prepared laptop the setup is already installed. Use `start.ps1` directly. If local policy disallows scripts, review the files and run them in a PowerShell session that permits local scripts under your organization's rules.

Visit [KnowledgeAI](http://127.0.0.1:5173), [Swagger](http://127.0.0.1:8000/docs) or [health](http://127.0.0.1:8000/api/health). Stop managed processes with `.\scripts\stop.ps1`. The launcher records process ID, image and start time, checks each before stopping, and leaves pre-existing services alone. Application stdout and stderr go to logs. Do not commit these files.

## Environment and models

Use `.venv\Scripts\Activate.ps1` to activate the environment or invoke the interpreter directly. The Windows launcher uses the project-local model store if `storage/models/manifests` exists. If the default Ollama instance lacks the configured chat model, the launcher can use a second loopback port, 11435, for the project models. Run `.\scripts\setup_models.ps1` to check or pull missing tags. Never delete the storage folder to solve an installation issue.

The project uses [Qwen3 1.7B](https://ollama.com/library/qwen3:1.7b) and [Nomic Embed Text](https://ollama.com/library/nomic-embed-text). Keep a single loaded model and one active inference request for low-memory systems. Close other memory-intensive programs before large imports. The first answer may wait for the embedding model to unload and the chat model to load.

| Variable | Purpose |
| --- | --- |
| OLLAMA_BASE_URL | Trusted operator-controlled service URL. Use loopback for desktop use. |
| OLLAMA_MODEL, OLLAMA_EMBEDDING_MODEL, OLLAMA_FALLBACK | Local tags. An empty fallback retries the primary model once. |
| LLM_TEMPERATURE, LLM_CONTEXT_WINDOW, LLM_MAX_TOKENS | Defaults when a new browser session is created. |
| CHUNK_SIZE, CHUNK_OVERLAP, TOP_K | Initial indexing and retrieval defaults. |
| MAX_UPLOAD_MB, KNOWLEDGE_STORAGE | Upload limit and persistent SQLite directory. |
| REQUEST_TIMEOUT, ALLOWED_ORIGINS | Model HTTP timeout in seconds and comma-separated browser origins. |
| LANGSMITH_TRACING, LANGSMITH_PROJECT, LANGSMITH_API_KEY | Optional hosted tracing. Leave disabled for private content. |
| ANALYTICS_URL, ANALYTICS_TABLES | Optional read-only database URL and comma-separated table allowlist. |
| OCR_ENABLED | Optional OCR for wholly image-based PDFs. Requires pdftoppm and tesseract on PATH. |

Configuration is loaded at process startup. Existing sessions keep their saved preferences. Use Settings to change them. Reindex after changing embedding models.

## Manual development

Start Ollama with the relevant model store. With a standard installation, `ollama list` should show both tags. In separate terminals run the following from the project root.

```powershell
uv sync --frozen --inexact --python 3.12
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

```powershell
Set-Location frontend
npm ci
npm run dev
```

If your checkout contains a portable Node runtime, dot-source scripts/common.ps1 in the frontend terminal before changing directories so npm.cmd is on PATH. The frontend proxies /api to the backend. No paid API key is required. For Linux or macOS use the equivalent .venv/bin/python and npm commands. The default developer workflow runs one worker.

## Optional Docker

From the root run `docker compose config` and `docker compose up --build`. Stop with `docker compose down`. The named workspace volume persists. The frontend uses Nginx and forwards unbuffered SSE. Only loopback ports 5173 and 8000 are published. Health checks cover the web server and FastAPI database connection. Check the online field separately for Ollama availability.

The backend reaches host Ollama at host.docker.internal on port 11434. Verify that the Docker Desktop host gateway can reach the local service and that both model tags exist there. A loopback-only host service may be unreachable from some container networks. Prefer the native launch on this laptop. Do not expose unauthenticated Ollama to a LAN or the internet. Docker runs use a separate data volume, independent from native Windows storage.
