import os
import tempfile
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

os.environ["LANGSMITH_TRACING"] = "false"
os.environ["KNOWLEDGE_STORAGE"] = str(Path(tempfile.gettempdir()) / "knowledgeai-tests")
from backend.app import db, inference, main, workflow
from backend.app.retrieval import index


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch, request):
    monkeypatch.setattr(db, "STORE", tmp_path)
    monkeypatch.setattr(workflow, "STORE", tmp_path)
    db.init()
    inference.query_vector.cache_clear()
    index.cache_clear()
    main.limits.clear()
    if request.node.get_closest_marker("live"):
        return

    def embed(texts, model, query=False):
        vectors = []
        for text in texts:
            v = np.array(
                [
                    float(any(x in text.lower() for x in ("leave", "holiday", "vacation"))),
                    float("return" in text.lower()),
                    0.05,
                ],
                dtype=np.float32,
            )
            vectors.append(v / np.linalg.norm(v))
        return vectors

    def generate(messages, cfg, emit, cancel):
        answer = "Annual leave is 24 days. [1]"
        emit({"type": "token", "text": answer})
        return answer, 23, "test-model"

    monkeypatch.setattr(inference, "embed", embed)
    monkeypatch.setattr(inference, "generate", generate)
    monkeypatch.setattr(inference, "models", lambda: {"online": True, "models": ["test-model"]})


@pytest.fixture
def client():
    with TestClient(main.app) as client:
        token = client.post("/api/session").json()["token"]
        client.headers["Authorization"] = "Bearer " + token
        yield client


@pytest.fixture
def base(client):
    return "/api/bases/" + client.post("/api/bases", json={"name": "QA library"}).json()["id"]
