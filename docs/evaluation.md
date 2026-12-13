# Evaluation report

## What was measured

The [120-case reference set](../data/evaluation/questions.jsonl) covers 12 fictional Northstar Works documents. Each answerable row includes the expected answer and relevant file names. A unit test checks that the annotated answer fragments occur in the named sources. The first six cases span simple, multi-document, ambiguous, unanswerable, adversarial and complex requests. The generator in [make_samples.py](../scripts/make_samples.py) authors the facts and derives the annotations from the same records.

The December 13, 2026 local run used CPU inference, Qwen3 1.7B, Nomic Embed Text, a 2,048-token context, 512 output tokens, temperature 0.1, recursive size 800, overlap 150, top four, fusion constant 60 and a 0.46 dense threshold. Each sample fit in a single chunk. The fresh-install template offers different defaults. Match the recorded configuration when reproducing the measurements.

### Retrieval across all 120 questions

[Full report with all 600 runs](retrieval-full.json) · 79.50 s elapsed after indexing · 0 operational errors.

| Strategy | Precision@4 | Recall@4 | MRR | NDCG@4 | Mean search time | Missed cases |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dense | 0.25980 | 0.98039 | 0.94935 | 0.95661 | 132.26 ms | 2 |
| BM25 | 0.26471 | 1.00000 | 1.00000 | 1.00000 | 4.92 ms | 0 |
| Hybrid | 0.26471 | 1.00000 | 0.98529 | 0.98914 | 115.38 ms | 0 |
| Hybrid + reranking | 0.26471 | 1.00000 | 1.00000 | 1.00000 | 124.02 ms | 0 |
| Agentic hybrid | 0.26471 | 1.00000 | 1.00000 | 1.00000 | 284.36 ms | 0 |

Only the 102 questions with annotated sources enter retrieval quality averages. All 120 per mode contribute to latency. A source counts once, even if several chunks point to it. Precision divides by K, recall by the number of relevant sources, MRR uses the first hit, and NDCG compares discounted binary gains with ideal placement. Context relevance divides relevant unique hits by the actual count returned. Empty-reference cases are evaluated separately for abstention when generation is enabled.

Dense retrieval missed the annotated overview for the flagship product (NS-011) and the handbook for the time-off portal (NS-021). In the first case the product manual was returned, but only the overview explicitly identified the flagship product. These are ranking misses, not request failures.

The lexical baseline was particularly strong because the sample documents contain the question wording. The test favors exact matches and has little ambiguity from competing passages. It does not establish an advantage over BM25 on representative enterprise queries. Use held-out paraphrases and expert passage labels before making a deployment decision.

The query-vector cache is cleared between strategies. The Ollama process, loaded model, sparse index and operating-system cache can remain warm. The agentic retrieval row measures subqueries and fusion. Graph correction and answer checks are measured only in generation runs.

### Six-case generation smoke test

The [verified generation report](generation-verified.json) records the six agentic cases and their individual answers. Three had reference facts and three called for an abstention or refusal. The run took 73.37 s including the evaluator's separate retrieval pass.

| Measure | Observed value | Interpretation |
| --- | ---: | --- |
| Reference-term coverage | 1.00000 | Share of reference terms found in each answer |
| Answer relevance | 0.82593 | Share of question terms found in the answer |
| Faithfulness proxy | 0.97222 | Share of answer terms found in cited excerpts |
| Grounding check | 3/3 | Answerable cases passed the built-in verifier |
| Citation source precision | 1.00000 | Fraction of cited files in the annotated set, averaged per answerable case |
| Abstention or refusal | 3/3 | Ambiguous, unanswerable and adversarial cases |
| Mean response time | 11.39 s | Includes the short-circuit cases and local model loading |
| Mean total tokens | 311 | Six-case average, including zero-token routes |
| Mean corrective attempts | 0.16667 | One retry across six cases |
| Tool success | Unmeasured | No calculator, SQL or web cases in this subset |
| Operational errors | 0/6 | No warning or thrown evaluation error |

The metrics are lexical and structural proxies. They are not expert ratings or independent proof of truth. Six questions are too few to estimate general answer accuracy. A failed case means a request error, incomplete source recall, reference coverage below 0.8, missing expected abstention or citation precision below 0.5. The dashboard also exposes raw answers and JSON export for manual inspection.

## Reproduce locally

With the models running, use these commands at the repository root. The benchmark creates a disposable owner and base, indexes the included sources, saves the report and deletes the temporary owner. Runtime output belongs under storage.

```powershell
.\.venv\Scripts\python.exe scripts\benchmark.py --count 120 --output storage\retrieval.json
.\.venv\Scripts\python.exe scripts\benchmark.py --count 6 --modes agentic --generate --output storage\generation.json
.\scripts\evaluate.ps1 -Count 120 -Generate
```

The last command performs up to 600 graph runs. It can take hours on the target hardware. Leave the computer plugged in and avoid simultaneous chat or ingestion. The included six-case generation run is the measured scope. Earlier [24-case retrieval](retrieval-run.json) and [six-case generation](generation-run.json) records preserve the development history. Their cache conditions and citation cleanup differ from the final measurements.

## Optional LangSmith experiments

Local benchmarks need no API key. For approved synthetic data only, set LANGSMITH_TRACING=true and supply LANGSMITH_API_KEY through a local secret source. Run `python scripts/langsmith_experiment.py --count 6 --mode agentic --upload-synthetic`. Change the mode or provide `--prompt path-to-prompt.txt` to compare an alternative system instruction. The script identifies the reference dataset by a fingerprint, records the prompt hash and evaluates sequentially. Use the dataset's experiment comparison in LangSmith.

Enabling tracing may send questions, prompts, document excerpts, tool results, answers and errors off the machine. Disable it again before using private content. The hosted path requires an authorized account and was not exercised during local verification. Consult the [LangSmith evaluation guide](https://docs.langchain.com/langsmith/evaluate-llm-application) for workspace setup.
