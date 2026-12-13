"""Optional, explicitly hosted evaluation on fictional Northstar data only."""

import argparse
import hashlib
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from langsmith import Client

from backend.app import db, workflow
from backend.app.config import ROOT, TRACING, Query, Settings
from backend.app.evaluation import cases, coverage
from backend.app.ingest import ingest


def score(outputs: dict, reference_outputs: dict):
    reference = reference_outputs["answer"]
    if not reference:
        return {"key": "abstention", "score": int(outputs["abstained"])}
    return {"key": "reference_term_recall", "score": coverage(reference, outputs["answer"])}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--upload-synthetic",
        action="store_true",
        help="Consent to upload synthetic inputs, outputs, prompts and traces.",
    )
    parser.add_argument("--count", type=int, choices=range(1, 121), default=6, metavar="N")
    parser.add_argument(
        "--mode", choices=["dense", "sparse", "hybrid", "rerank", "agentic"], default="agentic"
    )
    parser.add_argument(
        "--prompt", type=Path, help="Local plain-text system prompt variant for this experiment"
    )
    args = parser.parse_args()
    if not args.upload_synthetic or not TRACING:
        parser.error(
            "Hosted runs require --upload-synthetic, LANGSMITH_TRACING=true and LANGSMITH_API_KEY"
        )
    if args.prompt:
        workflow.SYSTEM = args.prompt.read_text(encoding="utf8")
    variant = hashlib.sha256(workflow.SYSTEM.encode()).hexdigest()[:10]
    subset = cases()[: args.count]
    fingerprint = hashlib.sha256(repr(subset).encode()).hexdigest()[:10]
    name = f"Northstar Works {args.count} · {fingerprint}"
    client = Client()
    if not client.has_dataset(dataset_name=name):
        dataset = client.create_dataset(name, description="Fictional KnowledgeAI reference questions")
        client.create_examples(
            dataset_id=dataset.id,
            examples=[
                {
                    "inputs": {"question": r["question"]},
                    "outputs": {"answer": r["answer"], "relevant": r["relevant"]},
                    "metadata": {"case": r["id"], "category": r["category"]},
                }
                for r in subset
            ],
        )
    db.init()
    owner = db.digest(db.create_session().encode())
    kb = db.uid()
    cfg = Settings(mode=args.mode)
    try:
        db.write("insert into bases values(?,?,?,?)", kb, owner, "Northstar experiment", time.time())
        # Only explicitly annotated sample names can enter this temporary base.
        for filename in sorted({n for r in cases() for n in r["relevant"]}):
            if Path(filename).name != filename:
                raise ValueError("Invalid sample path")
            result = ingest(kb, filename, (ROOT / "data/sample" / filename).read_bytes(), cfg)
            if result.get("warning"):
                raise RuntimeError(result["warning"])

        def target(inputs: dict):
            question = inputs["question"]
            if question not in {r["question"] for r in subset}:
                raise ValueError("Unrecognized hosted question")
            result = list(workflow.run(kb, Query(question=question), cfg, benchmark=True))[-1]
            return {
                "answer": result["answer"],
                "sources": [x["name"] for x in result["citations"]],
                "abstained": result["answer"] == workflow.ABSTAIN or result["intent"] == "blocked",
            }

        client.evaluate(
            target,
            data=name,
            evaluators=[score],
            max_concurrency=0,
            experiment_prefix=f"knowledgeai-{args.mode}-{variant}",
            metadata={"model": cfg.model, "embedding": cfg.embedding, "prompt_sha": variant},
        )
    finally:
        db.write("delete from owners where id=?", owner)


if __name__ == "__main__":
    main()
