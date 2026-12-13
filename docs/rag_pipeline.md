# Retrieval and grounding

## Ingestion

A job validates the file name and size, hashes the original bytes, checks the selected base for duplicates, extracts text, normalizes whitespace and splits each page independently. PDF pages retain their actual one-based page number. XLSX uses the one-based sheet index. Other formats use logical page 1. DOCX paragraphs and table cells are extracted without estimating rendered page breaks. Images, charts, workbook calculations and visual layout are outside the text index.

Fixed and recursive strategies count characters. Recursive splitting tries paragraph, line, sentence and space boundaries before the hard cut. Sentence mode prefers punctuation. Markdown mode prioritizes heading and paragraph boundaries. Token mode counts Unicode word and punctuation spans, independent of the model's tokenizer. Overlap must be smaller than size. Small passages can be expanded with adjacent passages on the same page when constructing the prompt.

An embedding failure during a new import leaves the text available to BM25 and displays a warning. Reindex after restarting the model. A failed replacement preserves the previous index. Reindex uses stored bytes, so import a URL again to fetch a changed page.

## Query path

```mermaid
flowchart TD
  Q[Question and scoped filters] --> V[Rewrite follow-ups and choose variants]
  V --> D[Cosine similarity above threshold]
  V --> S[BM25 with positive IDF]
  D --> F[Reciprocal rank fusion]
  S --> F
  F --> U[Deduplicate normalized passage text]
  U --> R[Optional lexical rerank and diversity penalty]
  R --> G[Grade evidence]
  G -->|Weak and within retry limit| V
  G -->|Sufficient| C[Budgeted context and numbered passages]
  G -->|Exhausted| A[Abstain]
  C --> L[Local model draft]
  L --> T[Check numbers, term coverage and citation indexes]
  T -->|Supported| O[Answer with inspectable excerpts]
  T -->|Unsupported| X[Extract source text or abstain]
```

Document and page filters run in SQL before candidate ranking. Every active branch contributes at most the larger of 12 and four times K candidates. For one-based ranks, each passage receives the sum of `1 / (fusion_constant + rank)` across the lists in which it appears. RRF combines positions without requiring calibrated BM25 and cosine scores. For ranks 1 and 3 with a constant of 60 the result is approximately 0.03227.

BM25 uses k1 = 1.5 and b = 0.75 with positive log-smoothed inverse document frequencies. The sparse branch uses word tokens, case folding and an English stop list. Dense retrieval uses Ollama embeddings with separate Nomic query and document prefixes. Unit normalization turns cosine similarity into a dot product.

| Mode | Behavior |
| --- | --- |
| Dense | Vector search only. Missing vectors surface an error if none are available. |
| BM25 | Lexical retrieval without calling an embedding model. |
| Hybrid | Both branches and RRF, with an explicit warning if dense search is unavailable. |
| Hybrid + reranking | Adds term coverage, file-title overlap and a cosine boost, then penalizes similar passages and repeated sources. |
| Agentic hybrid | Adds up to four query variants, protects lexical subquestion leaders, and enables bounded corrective searches in the chat graph. |

The playground displays first-pass retrieval, including variants. The chat graph additionally grades, retries and verifies. Reranking is a lightweight heuristic. Diversification uses an MMR-style relevance-minus-redundancy rule with Jaccard similarity. It is not a learned cross-encoder.

## Interpreting citations

The model receives untrusted quoted text and a separate system instruction. The verifier checks the referenced positions, numerical consistency and overlap of claim terms with the cited text. It can remove redundant references, replace poorly supported output with unmodified source excerpts, or abstain. These are conservative heuristics. A contradiction containing the same terms and numbers can still pass. Check the source card before acting on any result.
