# A five-minute tour

1. Open the app from the same browser profile and URL each time. On the overview page choose **Load sample library**. This creates Northstar Works, a fictional cold-chain company, and indexes 12 documents. A progress indicator shows the current file and stage.
2. In **Knowledge bases**, select the People handbook. Inspect the file hash, chunk text, source page and embedding tag. Importing the same bytes again returns a duplicate notice. Use the circular arrow to reindex after changing settings.
3. In **Retrieval**, search for “How many days of annual leave do employees receive?” Choose **Compare all five**. Inspect dense and BM25 ranks, RRF and final scores. A dash indicates a passage was absent from a list. Try filtering to a different source or page.
4. In **AI chat**, ask the same question. Open the source card and verify “24 paid days per calendar year” against the handbook. Ask “How many of those days carry over?” Keep the same conversation selected. For analysis, restrict the document selector and request a summary. Attachments become documents in the active base.
5. Open **Agent workflow** to see the selected turn's executed path and timings. Compare a document question with `calc: 84 * 0.58`. Try `web: https://example.org/ Summarize this page` to make a deliberate outbound request. A direct URL import saves the extracted text in the library. The web chat route stores its cited excerpts in the turn.
6. In **Evaluations**, choose six questions and run all five modes. Leave generation off for a retrieval-only check. Turn it on for a slower answer-quality run. Compare metrics, inspect failed cases and export JSON. Use a fresh base containing only the supplied samples for comparable results.
7. In **Settings**, adjust chunk size, overlap, K, cosine threshold, output budget, corrective retries, appearance and models. Save changes. Existing documents keep their original embeddings until reindexed.

## Optional analytics

Set ANALYTICS_URL to a separate read-only SQLite file such as `sqlite:///G:/Reports/metrics.db`, and ANALYTICS_TABLES to a comma-separated allowlist such as `orders,regions`. Restart the server. Ask `sql: schema`, `sql: count orders`, `sql: average total in orders` or `sql: list regions`. Only the supported forms compile to bounded SELECT statements. Use lower-case, simple identifiers. Results are shown in the conversation and its trace.

For PostgreSQL install the locked optional driver with `uv sync --extra postgres --frozen --inexact`. Supply a least-privilege `postgresql+psycopg://` connection URL through the environment. Only approved public-schema tables are exposed. Give this role access to safe reporting tables only. Any local session can use the operator-configured reporting source.

## Storage and privacy

A local browser token identifies the workspace. Clearing browser storage or switching between localhost and 127.0.0.1 starts a separate workspace. There is no password recovery. Keep the token private. Deleting a document removes it from future retrieval. Existing messages, reports, activity and checkpoint snapshots may retain excerpts. Delete the associated threads or the entire base when removing sensitive content.
