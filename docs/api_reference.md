# Local API reference

The API listens at [127.0.0.1:8000](http://127.0.0.1:8000/api/health). Use [Swagger UI](http://127.0.0.1:8000/docs) or [the generated OpenAPI schema](http://127.0.0.1:8000/openapi.json) to inspect the running version. Create a session once and supply the returned token as the HTTP Bearer credential. Use the same credential for later calls. API-created sessions are separate from the browser workspace.

| Method and path | Behavior |
| --- | --- |
| GET /api/health | Public database and Ollama readiness with local model names |
| POST /api/session | Create a local workspace credential, 201 |
| GET /api/dashboard | Aggregate counts, timing, activity and recent events |
| GET /api/models | Check local Ollama availability and installed model names |
| GET, PUT /api/settings | Read environment metadata and preferences, or replace the validated settings object |
| GET, POST /api/bases | List the owner's bases or create one using a name |
| DELETE /api/bases/{kb} | Delete the base, its content, reports, history and checkpoints |

All remaining paths are relative to `/api/bases/{kb}`.

| Method and suffix | Behavior |
| --- | --- |
| POST /documents | Multipart field files repeated up to eight times, returns job ID |
| GET /documents | List names, sizes, hashes, timestamps and vector counts |
| GET, DELETE /documents/{doc} | Inspect metadata or remove the source and its chunks |
| GET /documents/{doc}/chunks | Ordered page, ordinal, text, embedding tag and chunk ID |
| POST /documents/{doc}/reindex | Rebuild from stored content using current settings |
| POST /samples, POST /website | Import the fictional set or a direct public URL supplied as url |
| GET /jobs/{jid} | Poll state, stage, percent and result. Check per-file errors and duplicate flags. |
| POST /search | Return ranked passages with component ranks, scores, warnings and latency |
| POST /chat, POST /chat/stream | Return a final result or a stream of JSON SSE events |
| GET /threads | List conversation IDs with titles and message counts |
| GET, DELETE /threads/{tid} | Read turns or delete the conversation and its checkpoints |
| GET /traces | Inspect the 40 most recent workflow runs |
| POST /evaluations | Enqueue modes, count and generate options for the sample dataset |
| GET /evaluations | List saved report IDs and times |
| GET /evaluations/{rid} | Retrieve JSON. Add ?download=true for attachment headers. |

## Example request

```python
import httpx

with httpx.Client(base_url="http://127.0.0.1:8000/api/", timeout=180) as client:
    token = client.post("session").raise_for_status().json()["token"]
    client.headers["Authorization"] = "Bearer " + token
    base = client.post("bases", json={"name": "Field notes"}).raise_for_status().json()
    path = "bases/" + base["id"]
    job = client.post(path + "/samples").raise_for_status().json()
    import time
    while True:
        status = client.get(path + "/jobs/" + job["id"]).raise_for_status().json()
        if status["state"] in ("done", "error"):
            break
        time.sleep(1)
    if status["state"] == "error":
        raise RuntimeError(status["stage"])
    question = {"question": "How many annual leave days carry over?", "mode": "hybrid"}
    result = client.post(path + "/chat", json=question).raise_for_status().json()
    print(result["answer"], [source["name"] for source in result["citations"]])
```

The Query schema also accepts k, fusion, document ID, page, model and thread. Use the returned thread ID on a follow-up. Stream events have a type field. Handle thread, stage, step, token, recovery, error and final. Replace the draft with the final response. An upload or evaluation returns 202 when queued. Poll until done or error. Jobs live in memory and are eligible for cleanup after 30 minutes.

A missing or invalid session returns 401. Unknown or foreign resources return 404. Conflicts use 409, size violations 413, validation errors 422, overload 429 and unavailable services 503. A partial batch can finish with per-file errors.
