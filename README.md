<img src="frontend/public/mark.svg" width="52" alt="KnowledgeAI logo">

# KnowledgeAI — Enterprise Agentic Hybrid RAG System

[Installation](docs/installation.md) · [User guide](docs/user_guide.md) · [API](docs/api_reference.md) · [Architecture](docs/architecture.md) · [Evaluation](docs/evaluation.md) · [Security](docs/security.md)

KnowledgeAI turns files and public web pages into a searchable local library. A support analyst can check a refund deadline against the original policy, an employee can find a leave allowance, and an engineer can compare five retrieval strategies on the same question. Each cited answer links to the passage used to produce it.

Documents often live in different folders, formats and portals. A keyword search can miss paraphrases, while semantic search can miss exact policy names. KnowledgeAI combines both rankings, grades the resulting evidence, and can run a second search before answering. The included Northstar Works company and its records are fictional.

![A verified answer with its handbook citation in the live chat workspace](docs/images/chat.png)

## Windows quick start

For a fresh checkout, install [uv](https://docs.astral.sh/uv/getting-started/installation/), [Node.js 24 LTS](https://nodejs.org/en/download) and [Ollama](https://ollama.com/download/windows). From the project directory in PowerShell, run setup once.

```powershell
uv python install 3.12
.\scripts\setup.ps1
.\scripts\start.ps1
```

On a configured installation, run only `.\scripts\start.ps1`. Open [the workspace](http://127.0.0.1:5173). Choose **Load sample library**, wait for indexing and open **AI chat**. Ask “How many days of annual leave do employees receive?” Open the People handbook source card to verify the answer. Use `.\scripts\stop.ps1` to stop services managed by the launcher.

| Service | Address |
| --- | --- |
| React workspace | [127.0.0.1:5173](http://127.0.0.1:5173) |
| FastAPI health and model tags | [127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health) |
| Interactive Swagger documentation | [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) |
| OpenAPI schema | [127.0.0.1:8000/openapi.json](http://127.0.0.1:8000/openapi.json) |

## What you can do

- **Overview** shows real counts, recent activity, average retrieval and response times, and local model health.
- **Knowledge bases** support multiple uploads, URL import, hashing, duplicate detection, metadata, progress, preview, chunk inspection, deletion and reindexing.
- **AI chat** streams local drafts, validates references, saves conversations and supports scoped attachments, model selection, stop, copy and regeneration.
- **Retrieval** compares dense, BM25, hybrid, reranked and agentic search. Inspect component ranks, fusion scores, evidence, timing, K and metadata filters.
- **Agent workflow** shows actual node transitions, retry attempts, tool results, elapsed time and recovery events.
- **Evaluations** run the included reference set, preserve reports, chart latency and ranking metrics, and export JSON.
- **Settings** control model and chunking parameters, retrieval thresholds, diversity, upload limits and appearance.

![Dashboard with the fictional sample library and observed activity](docs/images/dashboard.png)

More live captures show [first launch](docs/images/welcome.png), [documents](docs/images/library.png), [retrieval](docs/images/retrieval.png), [workflow](docs/images/workflow.png), [evaluation](docs/images/evaluation.png), [dark mode](docs/images/dark.png) and [mobile layout](docs/images/mobile.png). These are Playwright screenshots of a real session. The evaluation screenshot shows a six-question browser run, separate from the full report below.

## Architecture

```mermaid
flowchart LR
  UI[React workspace] -->|HTTP and SSE| A[FastAPI session and base checks]
  A --> I[Bounded ingestion jobs]
  I --> P[Parse, clean, split and hash]
  P --> E[Ollama embeddings]
  E --> S[(SQLite sources and vectors)]
  A --> G[LangGraph supervisor]
  G --> H[Hybrid retrieval]
  H --> S
  G --> T[Scoped tools]
  G --> C[ChatOllama]
  G --> V[Verify and cite]
  V --> M[(Turns, history and traces)]
  G --> K[(SQLite checkpoints)]
  A --> B[Local evaluation]
  B --> H
  G -. opt-in .-> L[LangSmith]
```

**Ingestion.** PDF, TXT, Markdown, DOCX, CSV, XLSX, JSON, HTML and explicitly requested public pages become page-linked text passages. Choose fixed, recursive, sentence, Markdown or lexical-token splitting. File bytes, configuration snapshots, passage metadata and normalized vectors are committed together. Optional Poppler and Tesseract support covers fully scanned PDFs.

**Hybrid retrieval.** The service scopes the corpus by owner, base, file and page. A NumPy cosine scan and a BM25 index produce separate candidate lists. Reciprocal rank fusion combines one-based positions. Optional reranking rewards term coverage, and a diversity penalty discourages repetitive passages. The [pipeline guide](docs/rag_pipeline.md) describes scoring and failure behavior.

**Agent workflow.** A typed LangGraph controller validates, classifies, rewrites and routes the question. It can split a request, grade evidence, retry a weak search, generate from a character-limited prompt and check citations. Unsupported drafts can be replaced by source excerpts or an abstention. See the [conditional graph](docs/agent_workflow.md).

**Tools.** Try `calc: (84 - 12) / 6` or `web: https://example.org/ Summarize this page`. When an operator configures an approved reporting database, `sql: schema` and `sql: average total in orders` use inspected, allowlisted tables. SQL support is deliberately limited to named query forms. No free-form model SQL is executed.

**Storage.** SQLite keeps document bytes, float32 vectors, settings, chat turns, events and reports in storage/runtime. Checkpoints have a separate database. BM25 rebuilds from committed passages and caches the current corpus. For an 8 GB laptop, exact search avoids a separate vector service and a second consistency boundary. ChromaDB and FAISS are potential scale-up options. The current scan costs grow linearly with the corpus.

## Stack and source layout

| Layer | Implementation |
| --- | --- |
| Backend | Python 3.12, FastAPI, Uvicorn, Pydantic, SQLite, NumPy, optional PostgreSQL via SQLAlchemy and psycopg |
| Inference | Ollama, LangChain Core, ChatOllama, LangGraph, SQLite checkpointing, optional LangSmith |
| Interface | React 19, TypeScript, Vite, Tailwind CSS, Lucide, Recharts, Markdown and highlighted code |
| Verification | Pytest, Ruff, Vitest, Testing Library, Playwright, GitHub Actions |
| Packaging | uv.lock, pinned backend requirements, package-lock.json, PowerShell and optional Docker Compose |

```text
KnowledgeAI/
├── backend/             FastAPI app, graph, tools, retrieval, tests and Dockerfile
├── frontend/            React source, public assets, tests, Nginx and Dockerfile
├── data/
│   ├── sample/          12 fictional sources in five formats
│   └── evaluation/      120 annotated questions
├── docs/                Guides, Mermaid diagrams, screenshots and measured JSON
├── scripts/             Setup, start, stop, ingestion, evaluation and browser checks
├── .github/workflows/   Credential-free backend and frontend checks
├── .vscode/             Local interpreter and pytest settings
├── storage/             Ignored databases, caches, optional portable tools and model files
├── logs/                Ignored runtime diagnostics
└── pyproject.toml, uv.lock, docker-compose.yml, .env.example
```

## Configuration and development

The setup script respects an existing .env and synchronizes the local .venv from the lockfile. Select the interpreter in VS Code or use `.\.venv\Scripts\Activate.ps1`. Model setup checks and downloads `qwen3:1.7b` and `nomic-embed-text` when missing. To do that independently, run `.\scripts\setup_models.ps1`. No OpenAI key is required.

Set OLLAMA_BASE_URL, OLLAMA_MODEL, OLLAMA_EMBEDDING_MODEL, MAX_UPLOAD_MB and KNOWLEDGE_STORAGE in the operator environment as needed. Tracing defaults to disabled. Setting LANGSMITH_TRACING=true with a key may transmit prompts, source text, tool results and answers outside the computer. Read the [complete variable reference](docs/installation.md) first.

For manual development, start the local Ollama instance with both tags, then use separate terminals for the backend and frontend.

```powershell
uv sync --frozen --inexact --python 3.12
.\.venv\Scripts\python.exe main.py
```

```powershell
Set-Location frontend
npm ci
npm run dev
```

For optional containers, run `docker compose up --build`. The UI serves on 5173, the API on 8000, and the backend expects host Ollama through host.docker.internal:11434. The named volume preserves data. Confirm host reachability before relying on this path. See [installation and Docker notes](docs/installation.md).

## API and examples

Create a bearer credential with POST /api/session. GET and POST /api/bases manage libraries. Under /api/bases/{kb}, use /documents, /samples, /search, /chat/stream, /threads, /traces and /evaluations. Indexing and evaluation return job IDs for polling. See the [API reference and runnable Python example](docs/api_reference.md).

The sample library is available from the UI. The [ingestion script](scripts/ingest_samples.py) also accepts a local session credential through a hidden prompt. The benchmark script uses a disposable base and requires no browser credential.

## Measured evaluation

The [full retrieval run](docs/retrieval-full.json) issued 120 questions against each of five strategies. Relevance averages cover 102 questions with source annotations. The other 18 are ambiguous, unanswerable or adversarial. K was four.

| Mode | Recall@4 | MRR | Mean retrieval |
| --- | ---: | ---: | ---: |
| Dense | 0.9804 | 0.9494 | 132.26 ms |
| BM25 | 1.0000 | 1.0000 | 4.92 ms |
| Hybrid | 1.0000 | 0.9853 | 115.38 ms |
| Hybrid + reranking | 1.0000 | 1.0000 | 124.02 ms |
| Agentic hybrid | 1.0000 | 1.0000 | 284.36 ms |

The small corpus repeats the reference question wording, which strongly favors BM25. Two dense-only searches missed their annotated file. In a separate [six-case agentic smoke run](docs/generation-verified.json), all three answerable cases cited the expected sources and all three remaining cases abstained or refused. Mean response time was 11.39 seconds. These are local measurements with lexical checks. They do not establish general accuracy. See [methodology and limitations](docs/evaluation.md).

```powershell
.\scripts\evaluate.ps1 -Count 120
.\.venv\Scripts\python.exe scripts\benchmark.py --count 6 --modes agentic --generate
```

## Quality checks

```powershell
uv run --frozen --inexact ruff check backend scripts
uv run --frozen --inexact ruff format --check backend scripts
uv run --frozen --inexact pytest -q -m "not live"
# With both models running
.\.venv\Scripts\python.exe -m pytest -q
# With the backend and UI running
.\.venv\Scripts\python.exe -m playwright install chromium --only-shell
.\.venv\Scripts\python.exe scripts\browser_check.py
Set-Location frontend
npm run typecheck
npm run lint
npm test
npm run build
```

The local suite passed 78 backend tests including one live-model integration and four frontend component tests. The browser run covered upload, search, streamed generation, source preview, persisted history, settings, evaluation and mobile layout. GitHub Actions uses the offline subset. See [verification records](docs/verification.md).

## Security and limitations

Keep services on loopback. Browser tokens identify local workspaces and are stored in browser local storage. Uploads and conversations are stored locally without application-level encryption. Removing a document does not purge historical source excerpts in earlier turns. Operator-configured SQL access is shared across local sessions. Tool routing, file checks and evidence validation reduce risk but cannot guarantee safe or correct output. Read the [security model](docs/security.md) before handling sensitive data.

This is a local portfolio application. Large libraries, multi-user authorization, durable background jobs and automatic recovery of interrupted streams remain future work. The next evaluation priorities are independent paraphrases, passage-level judgments, stronger entailment checks and warm-versus-cold performance tests.

## Contributing and learning

Use a feature branch, preserve session boundaries, add a regression test for every behavioral fix and run the offline checks before opening a pull request. Keep real documents and environment files out of commits. The [code-reading roadmap](docs/learning_roadmap.md), [64-term glossary](docs/terminology.md), [100 interview questions](docs/interview_questions.md) and [engineering notes](docs/development_log.md) explain the design. See [troubleshooting](docs/troubleshooting.md) and the [changelog](CHANGELOG.md).

The source is licensed under the [MIT License](LICENSE). Models and dependencies retain their own license terms.
