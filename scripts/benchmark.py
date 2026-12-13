import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app import db
from backend.app.config import ROOT, Evaluation, Query, Settings
from backend.app.evaluation import evaluate
from backend.app.ingest import ingest
from backend.app.retrieval import search
from backend.app.workflow import run


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=6)
    parser.add_argument("--generate", action="store_true")
    parser.add_argument("--modes", nargs="+", default=["dense", "sparse", "hybrid", "rerank", "agentic"])
    parser.add_argument("--output", default="storage/benchmark.json")
    parser.add_argument("--verify-chat", action="store_true")
    args = parser.parse_args()
    db.init()
    token = db.create_session()
    owner = db.digest(token.encode())
    kb = db.uid()
    db.write("insert into bases values(?,?,?,?)", kb, owner, "Northstar Works", time.time())
    cfg = Settings()
    try:
        for f in sorted((ROOT / "data/sample").glob("*")):
            result = ingest(kb, f.name, f.read_bytes(), cfg)
            print(f.name, result["chunks"], result["warning"], flush=True)
        if args.verify_chat:
            q = "How many days of annual leave do employees receive?"
            print("Sources:", [x["name"] for x in search(kb, q, cfg)["hits"]])
            for item in run(kb, Query(question=q), cfg, benchmark=True):
                if item["type"] == "final":
                    print(item["answer"], item["verified"], item["tokens"], item["warning"], flush=True)
        report = evaluate(
            kb,
            cfg,
            Evaluation(count=args.count, modes=args.modes, generate=args.generate),
            lambda m, i, n: print(m, i, n, flush=True) if i % 10 == 0 else None,
        )
        out = ROOT / args.output
        out.parent.mkdir(exist_ok=True, parents=True)
        out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf8")
        print(json.dumps(report["summary"], indent=2))
    finally:
        db.write("delete from owners where id=?", owner)


if __name__ == "__main__":
    main()
