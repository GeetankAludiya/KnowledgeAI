import threading
import time
from functools import lru_cache

import httpx
import numpy as np
from langchain_ollama import ChatOllama
from langsmith import traceable

from .config import BASE, TIMEOUT, env

gate = threading.BoundedSemaphore(1)


def models():
    try:
        r = httpx.get(BASE + "/api/tags", timeout=4, trust_env=False)
        r.raise_for_status()
        return {"online": True, "models": [x["name"] for x in r.json()["models"]]}
    except (httpx.HTTPError, KeyError, ValueError):
        return {"online": False, "models": []}


def friendly(exc):
    msg = str(exc).lower()
    if "memory" in msg or "allocate" in msg or "500" in msg:
        return "Ollama could not load the model. Close other apps or lower the context window."
    if "404" in msg or "not found" in msg:
        return "Model missing. Run scripts/setup_models.ps1 or select an installed model."
    return "Local inference unavailable. Check the Ollama server and request timeout."


@traceable(run_type="embedding")
def embed(texts, model, query=False):
    result = []
    prefix = ("search_query: " if query else "search_document: ") if "nomic" in model else ""
    with gate, httpx.Client(timeout=TIMEOUT, trust_env=False) as client:
        for i in range(0, len(texts), 8):
            batch = texts[i : i + 8]
            for attempt in range(2):
                try:
                    r = client.post(
                        BASE + "/api/embed",
                        json={"model": model, "input": [prefix + t for t in batch], "keep_alive": "90s"},
                    )
                    r.raise_for_status()
                    a = np.array(r.json()["embeddings"], dtype=np.float32)
                    if a.ndim != 2 or len(a) != len(batch) or not np.isfinite(a).all():
                        raise ValueError("Invalid embedding batch")
                    result.extend(a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9))
                    break
                except (ValueError, KeyError, httpx.HTTPError) as exc:
                    if attempt:
                        raise RuntimeError(friendly(exc)) from exc
                    time.sleep(0.4)
    return result


@lru_cache(maxsize=96)
def query_vector(owner, model, text):
    return embed([text], model, True)[0]


def generate(messages, cfg, emit, cancel):
    fallback = env("OLLAMA_FALLBACK") or cfg.model
    with gate:
        for i, model in enumerate([cfg.model, fallback]):
            if cancel.is_set():
                raise InterruptedError
            tokens = 0
            parts = []
            try:
                llm = ChatOllama(
                    base_url=BASE,
                    model=model,
                    temperature=cfg.temperature,
                    num_ctx=cfg.window,
                    num_predict=cfg.output,
                    reasoning=False if "qwen3" in model.lower() else None,
                    client_kwargs={"timeout": TIMEOUT, "trust_env": False},
                    keep_alive="60s",
                )
                for piece in llm.stream(messages):
                    if cancel.is_set():
                        raise InterruptedError
                    if piece.usage_metadata:
                        tokens = piece.usage_metadata.get("total_tokens", 0)
                    if isinstance(piece.content, str) and piece.content:
                        parts.append(piece.content)
                        emit({"type": "token", "text": piece.content})
                if not parts:
                    raise RuntimeError("Empty generation")
                return "".join(parts).strip(), tokens, model
            except InterruptedError:
                raise
            except Exception as exc:
                if i or parts:
                    raise RuntimeError(friendly(exc)) from exc
                emit({"type": "recovery", "detail": friendly(exc) + " Retrying once."})
                time.sleep(0.5)
