import math
import re
import time
from collections import Counter
from functools import lru_cache

import numpy as np
from langsmith import traceable

from . import inference
from .db import rows

STOP = set(
    "a an are be by can could do does for from how i in is it its me my of on or our please tell that the their this to was what when where which who why will with would you and about much many there have has did we at per give show explain".split()
)


def terms(text):
    return [s for s in re.findall(r"[\w]+", text.casefold()) if s not in STOP and len(s) > 1]


@lru_cache(maxsize=3)
def index(kb, signature):
    docs = [Counter(terms(s)) for _, s in signature]
    freq = Counter(w for doc in docs for w in doc)
    sizes = [sum(d.values()) for d in docs]
    return docs, freq, sizes, max(1, sum(sizes) / max(len(docs), 1))


def bm25(q, docs, freq, sizes, avg):
    weights = {w: math.log(1 + (len(docs) - freq[w] + 0.5) / (freq[w] + 0.5)) for w in set(terms(q))}
    return [
        sum(
            idf * d[w] * 2.5 / (d[w] + 1.5 * (0.25 + 0.75 * sizes[i] / avg))
            for w, idf in weights.items()
            if d[w]
        )
        for i, d in enumerate(docs)
    ]


def rrf(rankings, k):
    scores = Counter()
    for ranking in rankings:
        for rank, idx in enumerate(ranking, 1):
            scores[idx] += 1 / (k + rank)
    return scores


def overlap(a, b):
    return len(a & b) / max(1, len(a | b))


def rewrite(q, history):
    if history and (
        re.search(r"\b(it|its|those|they|their|that|these|them|also|instead|this|what about)\b", q, re.I)
        or len(terms(q)) < 2
    ):
        return (history[-1]["q"] + " " + q)[:1700]
    return q


def variants(q, agentic):
    result = [q]
    if agentic:
        parts = re.split(r"\s+(?:and|versus|vs\.?|compared (?:to|with))\s+|[?;]\s*", q, flags=re.I)
        if len(parts) > 1:
            result.extend(x for x in parts if terms(x))
        short = " ".join(dict.fromkeys(terms(q)))
        if short and len(terms(q)) > 4:
            result.append(short)
    return list(dict.fromkeys(result))[:4]


@traceable(run_type="retriever")
def search(kb, q, cfg, document=None, page=None, extra=None):
    start = time.perf_counter()
    corpus = rows(
        """select chunks.id,doc,name,page,part,body,embedding,vec,origin from chunks join docs on docs.id=chunks.doc
        where kb=? and (? is null or doc=?) and (? is null or page=?) order by name,part""",
        kb,
        document,
        document,
        page,
        page,
    )

    def response(hits, warning=None):
        return {
            "hits": hits,
            "warning": warning,
            "ms": round((time.perf_counter() - start) * 1000, 2),
            "mode": cfg.mode,
        }

    if not corpus:
        return response([], "No matching indexed passages")
    warning = None
    dense = cfg.mode != "sparse"
    sparse = cfg.mode != "dense"
    ids = (
        [i for i, r in enumerate(corpus) if r["vec"] and r["embedding"] == cfg.embedding]
        if dense
        else []
    )
    if dense and len(ids) != len(corpus):
        warning = "Some vectors are missing or use another embedding model. Reindex affected files."
        if not ids and not sparse:
            raise RuntimeError(warning)
    matrix = np.stack([np.frombuffer(corpus[i]["vec"], dtype=np.float32) for i in ids]) if ids else None
    for row in corpus:
        row.pop("vec")
    sparse_index = index(kb, tuple((r["id"], r["body"]) for r in corpus)) if sparse else None
    rankings = []
    take = max(12, cfg.k * 4)

    def rank(values, kind, threshold):
        order = sorted((i for i in values if values[i] > threshold), key=values.get, reverse=True)[:take]
        rankings.append(order)
        for pos, i in enumerate(order, 1):
            row = corpus[i]
            row[kind + "_rank"] = min(pos, row.get(kind + "_rank", pos))
            row[kind] = round(max(float(values[i]), row.get(kind, 0)), 6)

    queries = variants(q, cfg.mode == "agentic") + ([extra] if extra else [])
    leaders = []
    for query in queries:
        if sparse:
            rank(dict(enumerate(bm25(query, *sparse_index))), "sparse", 0)
            if cfg.mode == "agentic" and query != q and rankings[-1] and len(terms(query)) >= 2:
                leaders.append(corpus[rankings[-1][0]]["id"])
        if matrix is not None:
            try:
                vector = inference.query_vector(kb, cfg.embedding, query)
                rank(dict(zip(ids, matrix @ vector, strict=True)), "dense", cfg.threshold)
            except (RuntimeError, ValueError) as exc:
                if not sparse:
                    raise RuntimeError("Dense retrieval unavailable. Check Ollama and reindex.") from exc
                warning = "Dense retrieval unavailable. Used BM25 only."
                matrix = None
    scores = rrf(rankings, cfg.fusion)
    qt = set(terms(q))
    pool = []
    seen = set()
    for i, score in scores.most_common():
        r = corpus[i]
        fingerprint = " ".join(r["body"].casefold().split())
        if fingerprint in seen:
            continue
        seen.add(fingerprint)
        words = set(terms(r["body"]))
        coverage = len(words & qt) / max(1, len(qt))
        r["coverage"] = round(coverage, 4)
        r["rrf"] = round(score, 8)
        boost = 0
        if cfg.mode in ("agentic", "rerank"):
            title = set(terms(r["name"]))
            boost = 0.46 * coverage + 0.1 * len(qt & title) / max(1, len(qt)) + 0.12 * r.get("dense", 0)
        r["score"] = round(score * (cfg.fusion + 1) / max(1, len(rankings)) + boost, 6)
        pool.append((r, words))
    selected = []
    while pool and len(selected) < cfg.k:

        def quality(item):
            r, w = item
            penalty = 0
            if selected and cfg.mode in ("agentic", "rerank"):
                penalty = cfg.diversity * max(
                    overlap(w, prev) + 0.3 * (r["doc"] == other["doc"]) for other, prev in selected
                )
            return r["score"] - penalty

        # Preserve the strongest lexical match for each subquestion before MMR.
        best = next((item for key in leaders for item in pool if item[0]["id"] == key), None)
        best = best or max(pool, key=quality)
        pool.remove(best)
        selected.append(best)
    return response([r for r, _ in selected], warning)


def contextualize(kb, hits, limit):
    """Expand short child matches to immediate siblings on the same page."""
    out = []
    for hit in hits:
        if limit < 70:
            break
        body = hit["body"]
        if len(body) < 320 and hit.get("doc"):
            siblings = rows(
                """select body from chunks join docs on doc=docs.id where kb=? and doc=? and page=? and part between ? and ? order by part""",
                kb,
                hit["doc"],
                hit["page"],
                hit["part"] - 1,
                hit["part"] + 1,
            )
            if siblings:
                body = body + "\n" + "\n".join(r["body"] for r in siblings if r["body"] != body)
        excerpt = body[:limit]
        out.append(hit | {"body": excerpt})
        limit -= len(excerpt)
    return out
