import json
import math
import time
from statistics import mean

from .config import ROOT, Query
from .db import digest, event, rows, uid, write
from .inference import query_vector
from .retrieval import search, terms
from .workflow import ABSTAIN, run


def cases():
    return [
        json.loads(x)
        for x in (ROOT / "data/evaluation/questions.jsonl").read_text(encoding="utf8").splitlines()
    ]


def retrieval_metrics(hits, expected, k):
    seen = set()
    gains = []
    for r in hits[:k]:
        name = r["name"]
        gains.append(int(name in expected and name not in seen))
        seen.add(name)
    ideal = sum(1 / math.log2(i + 2) for i in range(min(k, len(expected))))
    return {
        "precision": sum(gains) / k,
        "recall": sum(gains) / len(expected),
        "mrr": 1 / (gains.index(1) + 1) if 1 in gains else 0,
        "ndcg": sum(g / math.log2(i + 2) for i, g in enumerate(gains)) / ideal,
        "context_relevance": sum(gains) / max(1, len(gains)),
    }


def coverage(ref, pred):
    gold = set(terms(ref))
    return len(gold & set(terms(pred))) / max(1, len(gold))


def evaluate(kb, cfg, spec, progress=None):
    samples = {p.name: digest(p.read_bytes()) for p in (ROOT / "data/sample").glob("*") if p.is_file()}
    current = {r["name"]: r["hash"] for r in rows("select name,hash from docs where kb=?", kb)}
    if any(current.get(n) != h for n, h in samples.items()):
        raise ValueError(
            "Load the complete Northstar Works sample library into this knowledge base first."
        )
    dataset = cases()[: spec.count]
    details = []
    summary = []
    start = time.perf_counter()
    for mode in dict.fromkeys(spec.modes):
        # Do not give later strategies the previous strategy’s cached query embeddings.
        query_vector.cache_clear()
        options = cfg.model_copy(update={"mode": mode})
        group = []
        for case in dataset:
            expected = case["relevant"]
            q = case["question"]
            t = time.perf_counter()
            record = {
                "id": case["id"],
                "question": q,
                "category": case["category"],
                "mode": mode,
                "expected": expected,
                "reference": case["answer"],
                "error": 0,
            }
            try:
                result = search(kb, q, options)
                if result["warning"] and mode != "sparse":
                    raise RuntimeError(result["warning"])
                record.update(retrieval_ms=result["ms"], sources=[h["name"] for h in result["hits"]])
                if expected:
                    record.update(retrieval_metrics(result["hits"], expected, options.k))
                if spec.generate:
                    answer = list(run(kb, Query(question=q), options, benchmark=True))[-1]
                    answer_text = answer["answer"]
                    citations = answer["citations"]
                    record.update(
                        answer=answer_text,
                        tokens=answer["tokens"],
                        retries=answer["attempt"],
                        response_ms=answer["ms"],
                        fallback=int(answer["fallback"]),
                    )
                    if answer["warning"]:
                        record.update(error=1, reason=answer["warning"])
                    if expected:
                        source_text = " ".join(c["body"] for c in citations)
                        record.update(
                            correctness=coverage(case["answer"], answer_text),
                            answer_relevance=coverage(q, answer_text),
                            faithfulness=coverage(answer_text, source_text),
                            groundedness=int(answer["verified"] and bool(citations)),
                            citation_correctness=sum(c["name"] in expected for c in citations)
                            / max(1, len(citations)),
                        )
                    else:
                        record["abstention"] = int(
                            answer_text == ABSTAIN or answer["intent"] == "blocked"
                        )
                    if answer["intent"] in ("calculator", "website", "sql"):
                        record["tool_success"] = int(not answer["warning"])
                record["failed"] = bool(
                    record["error"]
                    or record.get("recall", 1) < 1
                    or record.get("correctness", 1) < 0.8
                    or record.get("abstention", 1) < 1
                    or record.get("citation_correctness", 1) < 0.5
                )
            except Exception as exc:
                record.update(
                    error=1,
                    failed=True,
                    reason=str(exc)[:160] if isinstance(exc, RuntimeError) else type(exc).__name__,
                )
            record["case_ms"] = round((time.perf_counter() - t) * 1000, 2)
            details.append(record)
            group.append(record)
            if progress:
                progress(mode, len(details), len(dataset) * len(set(spec.modes)))
        metrics = {}
        for key in [
            "precision",
            "recall",
            "mrr",
            "ndcg",
            "context_relevance",
            "retrieval_ms",
            "correctness",
            "answer_relevance",
            "faithfulness",
            "groundedness",
            "citation_correctness",
            "abstention",
            "response_ms",
            "tokens",
            "retries",
            "tool_success",
            "error",
            "fallback",
        ]:
            values = [x[key] for x in group if key in x]
            metrics[key] = round(mean(values), 5) if values else None
        summary.append(
            {"mode": mode, "n": len(group), "failed": sum(x["failed"] for x in group), **metrics}
        )
    rid = uid()
    report = dict(
        id=rid,
        created=time.time(),
        config=cfg.model_dump(),
        spec=spec.model_dump(),
        seconds=round(time.perf_counter() - start, 2),
        summary=summary,
        cases=details,
    )
    write("insert into reports values(?,?,?,?)", rid, kb, report["created"], json.dumps(report))
    event(kb, "Evaluated", f"{len(details)} question runs", report["seconds"] * 1000)
    return report
