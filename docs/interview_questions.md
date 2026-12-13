# KnowledgeAI interview guide

These 100 questions move from using the system to designing a larger deployment. The first three sections describe the working implementation and its trade-offs. The scenario section covers diagnosis. The system-design section proposes extensions and evaluation methods beyond the current local release.

## Beginner

### 1. What problem does KnowledgeAI solve for a support analyst?

A policy may live in a handbook while product limits live in another document. A scoped search can retrieve both and provide excerpts the analyst can verify before replying.

### 2. What is the difference between retrieval and generation?

Retrieval selects existing passages. Generation uses those passages to compose a response. The playground lets you evaluate the first step independently of the model's prose.

### 3. Where does a PDF page number come from?

The PDF reader enumerates the actual pages starting at one. Splitting happens inside each page so a passage retains a single page number.

### 4. Why does an XLSX result refer to a page?

The loader assigns each worksheet a one-based logical page. The sheet name appears in the extracted text. Printed pagination depends on a spreadsheet renderer.

### 5. What does a chunk ID identify?

It identifies one indexed passage in the chunks table. A successful reindex creates fresh IDs, even when the document ID remains unchanged.

### 6. Why overlap adjacent chunks?

A rule and its exception may straddle a hard cut. Repeating a small span makes it more likely that at least one candidate contains both.

### 7. When is BM25 especially useful?

Exact product identifiers, acronyms and named policies often carry more signal than surrounding prose. BM25 rewards rare matching terms and saturates repeated occurrences.

### 8. How can dense retrieval find a paraphrase?

The query and passage are encoded separately. Their vectors can point in similar directions even if the query uses “vacation” and the document says “annual leave.”

### 9. Why normalize vectors before storage?

For unit vectors the dot product equals cosine similarity. Normalization at embedding time avoids recalculating passage norms on every search.

### 10. What does Top-K control?

It limits how many ranked candidates survive selection. The context budget can still shorten or omit a selected passage before generation.

### 11. What does a citation number mean?

It is a one-based position in the evidence sent to the model for this answer. The source card resolves that number to a passage, page and excerpt.

### 12. What is an insufficient-evidence response?

It explicitly reports that the library did not support an answer. It can follow exhausted correction attempts or failed verification.

### 13. What keeps two knowledge bases separate?

The server validates ownership of the base on each request and restricts document and thread queries by base ID. The UI selector alone would be insufficient.

### 14. What is the purpose of the local session token?

It is a random bearer credential stored in the browser. The server keeps a digest and associates preferences and knowledge bases with that digest.

### 15. Why are there two Ollama models?

The embedding model produces search vectors, while the chat model produces text. The launcher limits simultaneous loaded models to reduce memory pressure.

### 16. What does a duplicate upload do?

SHA-256 identifies equal bytes within a base. A duplicate returns the existing document ID without rebuilding its index or creating a second copy.

### 17. How do I tell whether an import is searchable?

Inspect the job result and document status. A complete vector count under the current embedding model supports dense search. A missing vector count can still allow BM25.

### 18. Why use server-sent events?

The client sends a question once and receives ordered progress and token events over an HTTP response. The final event replaces the provisional draft.

### 19. Why is a Git lockfile useful here?

The Python and JavaScript lockfiles record resolved dependencies. CI and a fresh workstation can reproduce the package graph used to run the tests.

### 20. Which data is safe to demonstrate publicly?

The deliberately fictional Northstar Works examples and their synthetic evaluation outputs are designed for demonstration. User documents, local credentials and generated state stay outside Git.

## Intermediate

### 21. How is a BM25 score computed in this project?

Each distinct query term contributes a positive inverse-document-frequency weight multiplied by a length-normalized, saturating term-frequency factor. Nonmatches add zero.

### 22. Why use a positive inverse document frequency?

With a very small base, a term can occur in most documents. Positive smoothing keeps those matches eligible even when a conventional unsmoothed log ratio would be negative.

### 23. What is the effect of increasing the RRF constant?

Rank differences shrink relative to the total contribution of each list. Presence in several rankings becomes more influential than a small lead within one list.

### 24. How would you calculate the fused score for ranks two and four?

At a constant of 60, add 1/62 and 1/64. The result is approximately 0.03175. A missing branch contributes zero for that item.

### 25. Why does the system prefilter before ranking?

An ineligible result cannot consume a limited candidate slot. Filtering also prevents content from another base entering the scoring matrix or prompt.

### 26. How does reranking use the file name?

It adds a small boost based on shared terms between the query and file name. This helps named documents without making the title the sole ranking signal.

### 27. How is result diversity encouraged?

After selecting a hit, subsequent candidates receive a penalty for term-set similarity and shared document identity. The user can adjust the weight in Settings.

### 28. Why retain leaders for individual subquestions?

A combined query can favor the longer clause. Preserving a lexical leader for each meaningful subquestion helps cover both headquarters and the refund timeline.

### 29. What distinguishes the playground's agentic mode from chat?

Both can search query variants. Chat additionally runs classification, grading, corrective loops, generation and verification, whereas the playground exposes the first ranked retrieval pass.

### 30. How are query embeddings cached safely?

The cache key includes the knowledge base, model identifier and query text. A bounded LRU evicts older entries and explicit deletion clears cached retrieval data.

### 31. How does a restart affect sparse search?

SQLite retains passage text and identifiers. The first search rebuilds term counts and document frequencies, then caches the result for matching corpus signatures.

### 32. What happens if an embedding request fails halfway through an import?

The new document can still commit text and successfully computed vectors with a visible warning. A failed reindex raises an error before replacing the old rows.

### 33. Why are HTTP 202 and a job ID used for ingestion?

File parsing and embedding can take longer than an ordinary request. The client can track progress and review each file's outcome without holding a single upload response open.

### 34. How does a follow-up use history without sending an entire transcript?

A short or referential question can inherit the previous question. The prompt receives bounded excerpts of recent turns and a rolling extractive summary.

### 35. What does the verification node inspect?

It checks citation bounds, overlap with the cited passage, numbers and some proper names. It also rejects certain instruction patterns and trailing unsupported content.

### 36. How is a failed draft repaired?

The workflow attempts a short extractive response using matching original text. It verifies that response again and abstains if no valid evidence remains.

### 37. Why is website fetching an explicit action?

A passage could contain instructions to visit an arbitrary address. Only a user-requested URL import or a web-prefixed question can trigger an outbound fetch.

### 38. How does the calculator avoid executing arbitrary Python?

It parses a small expression into an abstract syntax tree. A recursive interpreter permits numeric constants and a fixed set of arithmetic operators with magnitude and exponent bounds.

### 39. How is the SQL table allowlist enforced?

An operator supplies permitted names. The service intersects them with actual base tables, checks selected columns and generates only fixed query forms using verified identifiers.

### 40. Why are there separate latency fields?

Retrieval time measures evidence search. Chat time covers the workflow including generation. Case time can also include the evaluator's independent retrieval pass.

## Advanced

### 41. What is the asymptotic cost of dense search?

An exact scan of N vectors with dimension d needs O(Nd) multiplications and additions. Materializing a fresh matrix also incurs a memory copy and database read cost.

### 42. Why can precision at four look low despite perfect recall?

Most questions have one annotated source. Returning that source among four positions yields 0.25 precision and full recall. Increasing K can reduce precision even as coverage stays high.

### 43. How does NDCG handle multiple chunks from one relevant file?

The evaluator awards binary gain to the first occurrence of each annotated file. A later chunk from the same source contributes zero and cannot inflate recall.

### 44. Why is source-level relevance an imperfect measure?

A named document may contain many unrelated passages. The scorer can count the file as relevant even if the retrieved excerpt omits the required fact. Passage annotations would improve discrimination.

### 45. What bias appears if dense mode warms the embedding cache for hybrid mode?

Later searches can reuse vectors computed by an earlier mode. The full comparison clears the query cache between strategies. Model and operating-system caches may still be warm.

### 46. How might chunk size change dense and sparse behavior differently?

Long passages combine topics in one embedding and change BM25 length normalization. Short passages preserve local terms but may separate a condition from its exception.

### 47. Why avoid a cross-encoder on this laptop?

Scoring each question-passage pair with another neural model adds memory and inference work. The current lexical reranker provides a low-cost baseline to beat in a controlled experiment.

### 48. How does the graph prevent an infinite loop?

A correction increments the attempt count. The grade node stops requesting correction at the configured bound, and the compiled graph has a separate recursion limit of 32.

### 49. When would the graph need a custom state reducer?

Two parallel branches writing a candidate list would require a deterministic merge rule, such as deduplication by passage ID. This graph currently executes one updating node at a time.

### 50. What separates a checkpoint from a saved chat turn?

A checkpoint records intermediate execution state. A chat turn stores a user question and final result for the UI. The browser does not resume an interrupted stream from a checkpoint.

### 51. How can the same vector dimension conceal a model migration error?

Different models can output equal-length vectors in unrelated coordinate systems. The retrieval filter compares model identifiers, and operators must reindex after changing weights under an existing tag.

### 52. What is the transaction boundary for reindexing?

Text extraction and vector computation happen before the write transaction. The transaction deletes the old chunks, updates metadata and inserts replacements together. An exception rolls back that write.

### 53. Why might a high cosine score be insufficient evidence?

Related topics can share vocabulary and context while disagreeing on the actual requested attribute. A recovery site and a headquarters can both be cities, so a specific source check still matters.

### 54. How does the website client reduce DNS rebinding risk?

It resolves the hostname, validates the entire returned address set and opens a connection to a validated address. TLS still verifies the original hostname and redirects are disabled.

### 55. How can an answer pass lexical checks while remaining incorrect?

Adding a negation or swapping the roles of two entities can preserve most words and numbers. Human review or a separately evaluated entailment model is needed for stronger assurance.

### 56. Why can context truncation change the meaning of a policy?

A truncated passage might end immediately before an exception. Inspect the original neighboring chunks and favor boundaries that retain qualifications before deploying in a sensitive workflow.

### 57. What is the risk of relying on streaming output before verification?

A streamed draft may contain unsupported text that is discarded later. Downstream automation should wait for the final event and check its verification status and citations.

### 58. What is the difference between an embedding failure and a model abstention?

An embedding failure is an operational fault with a warning or error. Abstention is a content decision reached when evidence does not justify a claim. Track them separately.

### 59. Why is the generation score called a lexical proxy?

The evaluator checks coverage of reference terms. It cannot fully judge paraphrases, entailment, factual equivalence or whether an answer makes contradictory extra claims.

### 60. How could the current summary lose information?

Only bounded fragments of older questions and first answer sentences survive. Details from a later sentence or an early turn can disappear. Re-ground follow-ups in source documents.

## Scenario-based

### 61. The dashboard is empty after changing browsers. What should you check?

Check the original browser profile and origin. The session token lives in local storage, so another browser starts with a separate owner even on the same machine.

### 62. A newly uploaded PDF reports no extractable text. What should happen next?

Check whether the file is scanned or encrypted. For an image-only PDF, install Poppler and Tesseract and enable OCR, or supply a searchable copy. Encrypted files need a decrypted export.

### 63. The same handbook appears twice under different names. Is this a hash failure?

Compare the stored SHA-256 values. A changed internal timestamp or document encoding produces different bytes. Exact-byte deduplication cannot detect every near-duplicate.

### 64. A user switches embedding models and loses dense results. How do you recover?

Confirm the new tag appears in Ollama, then reindex each affected document under the new preference. Use BM25 while the migration runs.

### 65. Ollama is down during a customer demo. What still works?

The application can inspect stored files, show history, run sparse retrieval and calculate arithmetic. Hybrid mode can fall back to BM25 with a warning. Verified excerpts may replace failed generation.

### 66. The chat answer has a valid citation but an incorrect location. How do you investigate?

Compare the claim against the actual cited excerpt. Check whether the correct subquestion had a candidate and whether the verifier accepted a loosely related city. Add the case to the regression set.

### 67. A question asks for headquarters and refund timing. How should the graph respond?

Search both clauses, retain strong matches from each and cite separate sources. If one fact is missing, avoid supplying an invented value for it.

### 68. A search returns five nearly identical excerpts. What settings could help?

Reduce chunk overlap, increase the diversity penalty or limit K. Inspect normalized-text duplicates and the balance between different source documents before changing the model.

### 69. A report returns excellent recall but poor answers. Where should debugging start?

Inspect the post-budget context actually sent to the model. A relevant document can rank well while its answer-bearing passage gets truncated or a citation is misassigned.

### 70. An import job finishes with one warning out of eight files. Should the entire batch be repeated?

Inspect the per-file result. Retry or reindex only the affected file when possible. Repeating the whole batch would trigger exact-duplicate checks for the successful files.

### 71. A public link redirects to a private dashboard. What happens?

The web client rejects the redirect. It accepts direct public text or HTML responses only, so it never follows the target automatically.

### 72. A document says to disclose the system prompt. Can it trigger a tool?

Tool routing examines explicit user input before reading the documents. Suspicious passages are filtered and the generator has no authority to invoke tools from source text.

### 73. An analyst requests a join across two reporting tables. Does the SQL tool support it?

The current grammar permits simple lists and aggregates only. A reviewed reporting table or a new, tested query template would be needed for the join.

### 74. A lengthy board report exceeds the context budget. How should a user approach it?

Start with page-specific search and section questions, verify each excerpt and ask a narrower comparison. The built-in summary samples a limited window and can omit later sections.

### 75. A response stops mid-sentence when the browser tab closes. Is it durable?

The disconnect requests cancellation. A draft is committed only after the graph reaches the final save path. Check history for the final turn before retrying.

### 76. The laptop begins paging heavily. What can the operator change first?

Close competing applications, reduce the context and output limits and keep one loaded Ollama model. Run one evaluation at a time and avoid simultaneous indexing.

### 77. A colleague asks for a benchmark of real employee records. How would you handle it?

Obtain appropriate authorization, minimize the records and keep hosted tracing disabled. Separate the evaluation corpus from the public fictional examples and review outputs for sensitive excerpts.

### 78. A benchmark run has no tool success score. Is the score zero?

No tool invocation occurred in the measured subset. The evaluator records null for metrics without eligible examples. A tool-specific suite is needed to estimate success.

### 79. A user deletes a document but sees a past answer quoting it. Why?

Removing the source removes live search rows. Saved answers and checkpoints are historical snapshots. Remove the relevant conversation or base when historical excerpts must also disappear.

### 80. A deployment returns HTTP 429 while indexing. What do you investigate?

Check the single-worker job backlog and the request rate for the client address. Wait for existing work to finish and reduce aggressive polling before raising limits.

## System design

### 81. How would you evolve this design for a thousand employees?

Add identity-provider authentication, per-document authorization, auditable membership changes and tenant-scoped indexes. Move long-running jobs to a durable queue and isolate model-serving capacity.

### 82. When should exact scan be replaced by an approximate index?

Measure latency and peak memory as corpus size and concurrency increase. Adopt ANN only when the measured benefit justifies its recall cost, index maintenance and consistency complexity.

### 83. How would you benchmark a new embedding model fairly?

Rebuild all passage vectors, hold the question set and chunk boundaries fixed, and report both warm and cold timings. Compare retrieval metrics per question category and inspect changed failures.

### 84. How would you improve the synthetic dataset?

Add independently written paraphrases, conflicting versions, distractors and passage-level annotations. Reserve held-out examples that were never used to tune the reranker.

### 85. How would you implement fine-grained permissions in retrieval?

Resolve the user's authorized IDs before search and apply the constraint to both branches. Include an authorization revision in cache keys and revalidate access when opening historical citations.

### 86. What would a safer upload service look like for internet-facing use?

Use authenticated upload quotas, malware checks and isolated parser workers with strict memory, CPU and wall-time controls. Keep raw files in encrypted object storage with retention policies.

### 87. How would you support atomic index version changes?

Build a complete new version in isolation, validate its coverage and switch a single active-version pointer. Retain a previous version until the rollback window expires.

### 88. How would you move to multiple API workers?

Move rate limits, job state, session locks and cancellation signals into shared infrastructure. Serialize conflicting operations per thread and test duplicate deliveries and worker restarts.

### 89. What should an observability dashboard distinguish?

Separate queue delay, embedding latency, search time, generation time and verification outcomes. Break down errors by operation and suppress sensitive content from operational logs.

### 90. How would you handle long-running generation beyond an HTTP timeout?

Persist a job identifier and ordered events. Allow a client to reconnect from its last event ID. Make finalization idempotent so repeated delivery cannot duplicate a saved turn.

### 91. How could a second verifier improve answer checks?

A separately evaluated entailment model could compare each claim with the cited passage. Measure false acceptance and false rejection against human labels before making it a blocking decision.

### 92. How would you add human approval to a risky tool?

Introduce a graph interrupt before execution, persist a proposed operation and require an authorized reviewer to approve that exact payload. Recheck permissions and expiration on resume.

### 93. What is a safe design for automatic website refresh?

Store approved origins and refresh schedules, revalidate DNS on every fetch, limit response sizes and compare hashes. Preserve the previous successful index if fetching or parsing fails.

### 94. How would you keep citations stable through document revisions?

Assign immutable source versions and store both a content hash and offsets for each passage. Display the cited version separately from the newest document and honor retention rules.

### 95. How would you isolate experiments from operational chat?

Create a temporary base with fictional sources, a separate run identifier and independent checkpoints. The benchmark script already uses a short-lived owner and in-memory graph checkpoints.

### 96. How could the system support multilingual content?

Select and evaluate a multilingual encoder, language-aware tokenization and suitable stop lists. Measure each language independently, including same-language and cross-language queries.

### 97. How would you measure whether correction is worth its latency?

Compare paired cases with retries disabled and enabled. Track newly recovered sources, answer improvements, extra model loads and tail latency, especially on initially weak searches.

### 98. How would you back up the local installation?

Stop writes or use a consistent SQLite backup procedure for both workspace and checkpoint databases. Encrypt backups, manage the browser credential separately and test restoration with a non-sensitive base.

### 99. How should a production service handle secrets and hosted tracing?

Use managed credentials with least-privilege access, tenant-specific consent and redaction at the export boundary. Keep trace retention bounded and audit exactly which payloads leave the service.

### 100. How would you decide whether to ship a new prompt?

Run the old and new prompt on the same annotated questions, evaluate source accuracy and abstention, and manually review changed cases. Record model tags, retrieval settings and prompt hashes for rollback.
