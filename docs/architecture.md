# Architecture and storage

KnowledgeAI is designed for one trusted Windows workstation. The browser owns a random session credential. FastAPI resolves its SHA-256 digest to an owner, checks the requested knowledge base, and scopes document, thread and report queries to that base. The development proxy keeps browser requests on the frontend origin.

```mermaid
flowchart LR
  Browser[React and TypeScript] -->|JSON / multipart / SSE| API[FastAPI]
  API --> Auth[Bearer session and base check]
  Auth --> Queue[Single indexing and evaluation worker]
  Auth --> Graph[LangGraph StateGraph]
  Auth --> Search[Retrieval service]
  Queue --> Load[Parsers and chunker]
  Load --> Emb[Ollama embeddings]
  Load --> DB[(SQLite workspace)]
  Emb --> DB
  Graph --> Search
  Search --> DB
  Search --> Emb
  Graph --> LLM[ChatOllama]
  Graph --> Tools[Calculator / explicit URL / SQL]
  Graph --> CP[(SQLite checkpoints)]
  Graph --> DB
  Graph -. optional traces .-> LS[LangSmith]
```

## Data ownership

| Record | Contents and lifetime |
| --- | --- |
| owners | Token digest and validated settings. Browser local storage holds the actual bearer token. |
| bases | Name, creation time and owning session. Names are unique within an owner. |
| docs | File bytes, name, SHA-256, optional URL, settings snapshot and timestamps. Identical bytes are unique per base. |
| chunks | Passage text, page, ordinal, model identifier and normalized float32 vector. Deleting a document cascades here. |
| threads and turns | Title, rolling extractive summary, questions, checked answers, cited excerpts, timings and public steps. |
| reports and events | Per-case measurements, aggregate metrics and activity records. Deleting a base cascades through the workspace tables. |
| checkpoints.sqlite3 | LangGraph state keyed by the server-generated thread ID. Explicit thread and base deletion also clears these checkpoints. |

The default path is `storage/runtime`. SQLite uses foreign keys and WAL on the workspace database. Uploaded bytes and searchable data share a transaction. Embeddings are reused for identical passage text in the same base and model. BM25 reconstructs from current passage IDs and bodies. The in-process memoization key includes the corpus, so a changed row set cannot reuse an old ranking.

## Why this stack

At small scale an exact vector scan is simple to inspect and gives a reference ranking with no approximation error. NumPy multiplies a matrix of unit vectors by one normalized query vector. SQLite holds the vectors and metadata together. This removes the need to coordinate a second write to Chroma or FAISS. A 768-dimensional float32 vector occupies 3,072 bytes before row overhead. At 10,000 passages the vector payload alone is about 29 MiB, with additional memory for rows, text and the temporary matrix. Large tenants would need an indexed vector service, partitioning and measured memory budgets.

The server serializes model calls, batches at most eight passages per embedding request and caps outstanding jobs. A single Python process owns job status, rate counters and the active-turn guard. Do not run multiple Uvicorn workers with this design. Committed data survives restarts. In-flight jobs require resubmission after a process exit.

## Code map

| Module | Responsibility |
| --- | --- |
| config.py, db.py | Environment defaults, Pydantic schemas, persistence and short-term memory |
| ingest.py, inference.py | Extractors, splitting, index writes, model batching and streamed generation |
| retrieval.py, workflow.py | Ranked evidence, context selection, typed graph, verification and traces |
| tools.py, evaluation.py | Explicit tool routes and local reference-based measurement |
| main.py | FastAPI dependency checks, bounded jobs, errors and SSE transport |
| frontend/src | App shell, knowledge manager, chat, developer views, shared evidence and API client |

The implementation uses Python's SQLite driver for local transactions and SQLAlchemy for the optional PostgreSQL client. LangChain's Ollama adapter handles generation. Direct Ollama HTTP calls expose embedding batches and service health.
