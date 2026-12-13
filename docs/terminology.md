# Retrieval and agent terminology

Each entry distinguishes a working mechanism, an optional integration or a concept used to explain a design choice. “Implemented” includes explicitly identified approximations.

### RAG

**Implemented** · Retrieval-augmented generation adds selected external text to the prompt. The People handbook supplies the number of leave days.

### Naive RAG

**Concept** · A single retrieval followed by generation is a simple baseline. Dense mode approximates its retrieval stage, while chat still applies verification.

### Advanced RAG

**Implemented** · Quality improvements can occur before, during and after search. Here those steps include follow-up rewriting, rank fusion and citation checking.

### Hybrid RAG

**Implemented** · Lexical and semantic rankings contribute to the same evidence list. A product name can match BM25 even when the rest of a question is paraphrased.

### Agentic RAG

**Implemented** · A controller chooses actions from the current state. The graph can request another search or abstain when the evidence is weak.

### Corrective RAG

**Implemented** · An evidence grade can trigger a revised retrieval pass. KnowledgeAI expands search terms and bounds retries.

### Conversational RAG

**Implemented** · Previous turns help interpret the next question. A follow-up about “those days” inherits the last leave question.

### Embeddings

**Implemented** · A model maps text to a vector of features. Nomic produced 768 coordinates for each passage in the local run.

### Dense retrieval

**Implemented** · Similarity between query and passage vectors supplies candidates, even when exact words differ. The model tag must match the stored vector.

### Sparse retrieval

**Implemented** · A lexical index represents a document by its observed terms. The current implementation counts occurrences for BM25.

### BM25

**Implemented** · A probabilistic ranking formula uses inverse document frequency, saturating term frequency and document length. The implementation uses k1 1.5 and b 0.75.

### TF-IDF

**Concept** · Term frequency times inverse document frequency rewards distinctive words. It would provide a simpler alternative to the implemented BM25 branch.

### Cosine similarity

**Implemented** · The cosine of the angle between vectors measures directional alignment. The settings threshold filters the dense list.

### Euclidean distance

**Concept** · The straight-line distance between vectors equals the square root of their squared differences. Unit vectors can be ranked equivalently by minimum distance or maximum cosine.

### Dot product

**Implemented** · Sum of coordinate-wise products. A matrix-vector product computes all dense scores for a scoped corpus at once.

### HNSW

**Concept** · Hierarchical Navigable Small World graphs connect nearby vectors at several resolutions. A future large index could use this structure to avoid scanning every row.

### ANN

**Concept** · Approximate nearest-neighbor search trades exactness for speed. Evaluate it against the current exact scan before migration.

### FAISS

**Concept** · A vector-search library with exact and approximate indexes. It is a possible experimental backend for a much larger library.

### Vector databases

**Concept** · Systems for persisted vectors, similarity search and metadata constraints. KnowledgeAI stores vectors in SQLite and scores them in application memory.

### ChromaDB

**Concept** · A vector database with collection and metadata APIs. Integrating it would require consistency between its collections and SQLite document deletion.

### Chunking

**Implemented** · Divide large texts into bounded retrieval units. PDF page boundaries are preserved before any splitting.

### Chunk overlap

**Implemented** · Repeated text at the edge of consecutive chunks reduces boundary loss. Too much overlap can increase duplicate results and memory usage.

### Metadata filtering

**Implemented** · Limit the candidate set using attributes. A document ID and page restrict SQL rows before either search branch runs.

### Reciprocal Rank Fusion

**Implemented** · RRF adds reciprocal positions across result lists. A passage ranked first by both branches earns two contributions of 1/61 at the default constant.

### Reranking

**Implemented** · Reorder candidates using additional features. Term coverage, file name overlap, dense score and redundancy affect the final selection.

### Bi-encoders

**Implemented** · Independent query and passage encoding permits precomputed passage vectors. Nomic uses different input prefixes for the two roles.

### Cross-encoders

**Concept** · A joint query-passage model scores each pair. The current laptop configuration avoids this additional model and uses lexical heuristics.

### MMR

**Implemented** · Maximum Marginal Relevance balances relevance and novelty. The project uses an MMR-style penalty based on shared terms and repeated documents.

### Query rewriting

**Implemented** · Reformulate the search text while preserving the question. Ambiguous continuations can include the last user question.

### Multi-query retrieval

**Implemented** · Search several formulations and merge their rankings. The agentic mode creates at most four initial variants.

### Query decomposition

**Implemented** · Break a compound request into subquestions. Separate headquarters and refund questions can each contribute a leading passage.

### Multi-hop retrieval

**Implemented** · A later search uses clues found in an earlier result. The corrective node can add capitalized names from the first passage.

### Context compression

**Implemented** · Reduce retrieved material before generation. Here the system applies a character budget and truncation without a learned compressor.

### Prompt engineering

**Implemented** · Instructions and evidence formatting shape generation. The system asks for short answers with numbered evidence and an insufficient-information signal.

### Hallucinations

**Concept** · Claims unsupported by the available evidence. A plausible but wrong city for headquarters illustrates why entity checks matter.

### Groundedness

**Implemented** · Whether a claim has support in its sources. Lexical and numeric checks provide a limited automated proxy for this property.

### LCEL

**Concept** · LangChain Expression Language composes runnables with operators such as a pipe. This project uses explicit graph edges for routing instead.

### Runnables

**Implemented** · LangChain components with common invocation and streaming methods. The graph and ChatOllama expose streaming interfaces.

### LangChain tools

**Concept** · Named functions exposed to a model through schemas. KnowledgeAI instead calls ordinary scoped Python functions through a deterministic supervisor.

### Tool calling

**Implemented** · Selecting and invoking a bounded external operation. Only explicit calculator, SQL and web prefixes activate the corresponding functions.

### ReAct

**Concept** · A framework in which a model alternates between deciding and acting. KnowledgeAI uses explicit conditionals and exposes execution events without reasoning transcripts.

### Structured outputs

**Implemented** · Machine-readable results with known fields. Pydantic validates API requests and settings, and the graph produces typed state and JSON events. Free-form model text is checked separately.

### LangGraph states

**Implemented** · Typed dictionaries containing the current question, candidates, route, attempts and final answer. Each invocation initializes the turn-specific fields.

### Nodes

**Implemented** · Functions that read graph state and emit updates. The grade node decides whether evidence is adequate.

### Edges

**Implemented** · Links controlling what runs next. After generation, the workflow always calls the verifier.

### Conditional routing

**Implemented** · Choose a next node from a state value. A rejected draft goes to repair, while a supported draft goes to citation validation.

### State reducers

**Concept** · Rules for combining multiple updates to a field. Sequential nodes use default overwrite behavior. A parallel fan-out would need explicit merging.

### Checkpointing

**Implemented** · Save intermediate graph state by thread. The SQLite saver stores node transitions until the thread or base is removed.

### Durable execution

**Concept** · Resume work safely after interruption using persisted state and idempotent operations. The current UI does not automatically resume interrupted streams or jobs.

### Human-in-the-loop

**Concept** · An explicit pause for review or approval inside a workflow. Source cards allow inspection, but no approval node is implemented.

### Agent orchestration

**Implemented** · A supervisor coordinates specialized functions. Here intent and evidence quality determine whether search, calculation or verification runs.

### LangSmith tracing

**Optional** · Optional hosted recording of graph and model spans. It requires explicit tracing configuration and a key, and can transmit source content.

### Observability

**Implemented** · Measurements that explain system behavior. Step duration, warnings, retry count, model name and tokens appear alongside the final answer.

### RAG evaluation

**Implemented** · Measure retrieval separately from answer generation. Northstar provides annotated source names and reference answers for both stages.

### Precision@K

**Implemented** · Number of distinct relevant source hits divided by requested K. One relevant file at K=4 gives 0.25, even when it ranks first.

### Recall@K

**Implemented** · Fraction of annotated source files found in the first K positions. Finding one of two expected documents gives 0.5.

### MRR

**Implemented** · Mean reciprocal rank averages the inverse rank of the first relevant result. A miss contributes zero.

### NDCG

**Implemented** · Normalized discounted cumulative gain divides discounted binary relevance by the ideal ordering. The scorer rewards early hits and counts each source once.

### Faithfulness

**Implemented** · How closely an answer follows the evidence. The local proxy measures the share of answer terms found in the cited excerpts.

### Answer correctness

**Implemented** · Agreement with a reference answer. The local proxy measures reference-term coverage and can miss contradictions or legitimate paraphrases.

### LLMOps

**Implemented** · Versioning, deploying, measuring and maintaining model-backed software. Lockfiles, recorded runs, opt-in traces and CI form the local workflow.

### REST APIs

**Implemented** · Resource-oriented HTTP interfaces. GET lists documents, POST submits work and DELETE removes an owned document.

### Caching

**Implemented** · Reuse previous computations. A bounded query-vector cache keys on base, embedding model and query, and passage vectors persist in SQLite.

### Prompt injection

**Concept** · Untrusted input tries to redirect a model or disclose information. Input rules, quoted evidence and deterministic tool routing reduce exposure but cannot detect every attack.
