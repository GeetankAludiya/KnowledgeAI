import json
import logging
import sqlite3
import threading
import time
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from starlette.concurrency import iterate_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import db, inference, tools
from .config import BASE, MAX_BYTES, ROOT, TRACING, Evaluation, Link, Name, Query, Settings, env
from .evaluation import evaluate
from .ingest import filename, ingest
from .retrieval import index, search
from .workflow import clear_checkpoint, run

log = logging.getLogger("knowledgeai")
jobs = {}
pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="knowledge-worker")
limits = defaultdict(deque)
lock = threading.Lock()
active = set()
origins = env("ALLOWED_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173").split(",")


@asynccontextmanager
async def lifespan(app):
    db.init()
    yield


app = FastAPI(title="KnowledgeAI", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver", "backend", "[::1]"]
)


@app.middleware("http")
async def security(request: Request, call_next):
    now = time.monotonic()
    key = request.client.host if request.client else "local"
    bucket = limits[key]
    while bucket and bucket[0] < now - 60:
        bucket.popleft()
    if len(bucket) >= 360:
        return JSONResponse({"detail": "Too many requests. Retry in one minute."}, 429)
    bucket.append(now)
    if request.method in {"POST", "PUT"}:
        length = request.headers.get("content-length", "")
        if not length.isdecimal() or int(length) > (
            MAX_BYTES * 8 + 65536 if request.url.path.endswith("/documents") else 65536
        ):
            return JSONResponse({"detail": "Missing content length or request too large"}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(ValueError)
async def invalid(request, exc):
    return JSONResponse({"detail": str(exc)[:240]}, 422)


@app.exception_handler(sqlite3.IntegrityError)
async def conflict(request, exc):
    return JSONResponse({"detail": "Duplicate record or resource was removed"}, 409)


@app.exception_handler(RuntimeError)
async def unavailable(request, exc):
    return JSONResponse({"detail": str(exc)[:180]}, 503)


@app.exception_handler(Exception)
async def unexpected(request, exc):
    log.error("Request failed: %s", type(exc).__name__)
    return JSONResponse({"detail": "Request failed. Check local service logs."}, 500)


def session(auth: HTTPAuthorizationCredentials = Depends(HTTPBearer(auto_error=False))):
    if auth and len(auth.credentials) < 100:
        owner = db.digest(auth.credentials.encode())
        if db.rows("select id from owners where id=?", owner):
            return owner
    raise HTTPException(401, "Open a valid local session")


def scoped(kb: str, owner=Depends(session)):
    db.one("select id from bases where id=? and owner=?", kb, owner)
    return owner


@app.get("/api/health")
def health():
    db.one("select 1 as ok")
    return {"status": "ok", "database": "online", **inference.models()}


@app.post("/api/session", status_code=201)
def create_session():
    return {"token": db.create_session()}


@app.get("/api/settings")
def preferences(owner=Depends(session)):
    return {
        "settings": db.settings(owner),
        "ollama": BASE,
        "tracing": TRACING,
        "max_mb": MAX_BYTES // 1048576,
        "storage": "SQLite · local persistent storage",
        "analytics": bool(all(tools.analytics_config())),
    }


@app.put("/api/settings")
def update(cfg: Settings, owner=Depends(session)):
    db.write("update owners set settings=? where id=?", cfg.model_dump_json(), owner)
    return cfg


@app.get("/api/models")
def list_models(owner=Depends(session)):
    return inference.models()


@app.get("/api/bases")
def bases(owner=Depends(session)):
    return db.rows(
        """select b.id,b.name,b.created,count(distinct d.id) documents,count(c.id) chunks,
        (select count(*) from threads where kb=b.id) conversations from bases b left join docs d on b.id=d.kb
        left join chunks c on d.id=c.doc where b.owner=? group by b.id order by b.created desc""",
        owner,
    )


@app.post("/api/bases", status_code=201)
def create_base(body: Name, owner=Depends(session)):
    kb = db.uid()
    db.write("insert into bases values(?,?,?,?)", kb, owner, body.name, time.time())
    db.event(kb, "Created", body.name)
    return {"id": kb, "name": body.name}


def busy(kb):
    if any(x["kb"] == kb and x["state"] in ("queued", "running") for x in jobs.copy().values()) or any(
        k == kb for k, _ in active.copy()
    ):
        raise HTTPException(409, "Wait for the active operation to finish")


def invalidate():
    index.cache_clear()
    inference.query_vector.cache_clear()


@app.delete("/api/bases/{kb}")
def delete_base(kb: str, owner=Depends(scoped)):
    busy(kb)
    for row in db.rows("select id from threads where kb=?", kb):
        clear_checkpoint(row["id"])
    db.write("delete from bases where id=? and owner=?", kb, owner)
    invalidate()
    return {"deleted": kb}


@app.get("/api/dashboard")
def dashboard(owner=Depends(session)):
    values = bases(owner)
    recent = db.rows(
        """select e.*,b.name as base from events e join bases b on b.id=e.kb
        where b.owner=? order by e.created desc limit 12""",
        owner,
    )
    stats = db.rows(
        """select kind,count(*) as n,round(avg(ms),1) as average from events e join bases b on b.id=e.kb where b.owner=? group by kind""",
        owner,
    )
    chart = db.rows(
        """select strftime('%Y-%m-%d',e.created,'unixepoch','localtime') as day,
      sum(kind='Indexed') as documents,sum(kind='Answered') as answers,sum(kind='Retrieved') as searches
      from events e join bases b on e.kb=b.id where owner=? and e.created>? group by day order by day""",
        owner,
        time.time() - 86400 * 30,
    )
    return {"bases": values, "recent": recent, "stats": {x["kind"]: x for x in stats}, "chart": chart}


def submit(kb, task):
    with lock:
        for jid, j in list(jobs.items()):
            if j["state"] in ("done", "error") and time.time() - j["created"] > 1800:
                jobs.pop(jid)
        if sum(j["state"] in ("queued", "running") for j in jobs.values()) >= 4:
            raise HTTPException(429, "Worker busy. Retry after indexing finishes.")
        jid = db.uid()
        job = {
            "id": jid,
            "kb": kb,
            "state": "queued",
            "stage": "Queued",
            "percent": 0,
            "created": time.time(),
        }
        jobs[jid] = job

    def worker():
        def progress(stage, pct):
            job.update(stage=stage, percent=round(pct), state="running")

        try:
            progress("Starting", 1)
            result = task(progress)
            job.update(state="done", stage="Complete", result=result, percent=100)
        except Exception as exc:
            log.error("Job %s failed: %s", jid, type(exc).__name__)
            job.update(
                state="error",
                stage=str(exc)[:240]
                if isinstance(exc, (ValueError, RuntimeError))
                else "Processing failed. Check the file and local services.",
            )

    pool.submit(worker)
    return {"id": jid}


@app.get("/api/bases/{kb}/jobs/{jid}")
def job_status(kb: str, jid: str, owner=Depends(scoped)):
    job = jobs.get(jid)
    if not job or job["kb"] != kb:
        raise HTTPException(404, "Job missing or expired")
    return job.copy()


def batch(kb, files, cfg):
    def work(progress):
        results = []
        for i, (name, data) in enumerate(files):
            try:

                def update(stage, pct, i=i, name=name):
                    progress(name + " · " + stage, (100 * i + pct) / len(files))

                results.append(ingest(kb, name, data, cfg, progress=update))
            except ValueError as exc:
                results.append({"name": name, "error": str(exc)[:180]})
        return results

    return submit(kb, work)


@app.post("/api/bases/{kb}/documents", status_code=202)
def upload(kb: str, files: list[UploadFile], owner=Depends(scoped)):
    if len(files) > 8:
        raise HTTPException(413, "Upload up to eight files at once")
    blobs = []
    limit = db.settings(owner).upload_mb * 1048576
    for file in files:
        name = filename(file.filename)
        blob = file.file.read(limit + 1)
        if len(blob) > limit:
            raise HTTPException(413, "Document too large")
        blobs.append((name, blob))
    return batch(kb, blobs, db.settings(owner))


@app.post("/api/bases/{kb}/samples", status_code=202)
def samples(kb: str, owner=Depends(scoped)):
    files = [(p.name, p.read_bytes()) for p in sorted((ROOT / "data/sample").glob("*")) if p.is_file()]
    return batch(kb, files, db.settings(owner))


@app.post("/api/bases/{kb}/website", status_code=202)
def add_website(kb: str, body: Link, owner=Depends(scoped)):
    def task(progress):
        progress("Reading page", 3)
        host, content = tools.website(body.url)
        return [
            ingest(
                kb,
                host + ".txt",
                content.encode(),
                db.settings(owner),
                origin=body.url,
                progress=progress,
            )
        ]

    return submit(kb, task)


@app.get("/api/bases/{kb}/documents")
def documents(kb: str, owner=Depends(scoped)):
    return db.rows(
        """select d.id,d.name,d.created,d.bytes,d.origin,d.hash,count(c.id) chunks,
        count(c.vec) vectors,max(c.embedding) embedding from docs d left join chunks c on c.doc=d.id where d.kb=? group by d.id order by d.created desc""",
        kb,
    )


@app.get("/api/bases/{kb}/documents/{doc}")
def metadata(kb: str, doc: str, owner=Depends(scoped)):
    row = db.one("select name,config,hash,origin,bytes,created from docs where kb=? and id=?", kb, doc)
    row["config"] = json.loads(row["config"])
    return row


@app.get("/api/bases/{kb}/documents/{doc}/chunks")
def chunks(kb: str, doc: str, owner=Depends(scoped)):
    db.one("select id from docs where kb=? and id=?", kb, doc)
    return db.rows(
        "select id,part,page,body,length(body) as length,embedding,vec is not null as indexed from chunks where doc=? order by part",
        doc,
    )


@app.post("/api/bases/{kb}/documents/{doc}/reindex", status_code=202)
def reindex(kb: str, doc: str, owner=Depends(scoped)):
    row = db.one("select name,raw,origin from docs where kb=? and id=?", kb, doc)
    return submit(
        kb, lambda p: [ingest(kb, row["name"], row["raw"], db.settings(owner), row["origin"], doc, p)]
    )


@app.delete("/api/bases/{kb}/documents/{doc}")
def delete_doc(kb: str, doc: str, owner=Depends(scoped)):
    busy(kb)
    row = db.one("select name from docs where kb=? and id=?", kb, doc)
    db.write("delete from docs where kb=? and id=?", kb, doc)
    db.event(kb, "Removed", row["name"])
    invalidate()
    return {"deleted": doc}


@app.post("/api/bases/{kb}/search")
def query(kb: str, body: Query, owner=Depends(scoped)):
    result = search(kb, body.question, body.options(db.settings(owner)), body.document, body.page)
    db.event(kb, "Retrieved", body.question[:85], result["ms"])
    return result


@app.get("/api/bases/{kb}/threads")
def threads(kb: str, owner=Depends(scoped)):
    return db.rows(
        """select t.id,t.title,coalesce(max(r.created),t.created) as created,count(r.id) as messages
        from threads t left join turns r on r.thread=t.id where t.kb=? group by t.id order by created desc""",
        kb,
    )


@app.get("/api/bases/{kb}/threads/{tid}")
def history(kb: str, tid: str, owner=Depends(scoped)):
    db.one("select id from threads where kb=? and id=?", kb, tid)
    result = db.rows("select id,question,created,result from turns where thread=? order by created", tid)
    return [r | {"result": json.loads(r["result"])} for r in result]


@app.delete("/api/bases/{kb}/threads/{tid}")
def delete_thread(kb: str, tid: str, owner=Depends(scoped)):
    busy(kb)
    db.one("select id from threads where kb=? and id=?", kb, tid)
    clear_checkpoint(tid)
    db.write("delete from threads where id=? and kb=?", tid, kb)
    return {"deleted": tid}


@app.get("/api/bases/{kb}/traces")
def traces(kb: str, owner=Depends(scoped)):
    runs = db.rows(
        "select r.id,r.question,r.created,r.result from turns r join threads t on t.id=r.thread where t.kb=? order by r.created desc limit 40",
        kb,
    )
    return [
        {
            "id": r["id"],
            "question": r["question"],
            "created": r["created"],
            **{
                k: v
                for k, v in json.loads(r["result"]).items()
                if k in ("trace", "intent", "ms", "attempt", "tokens", "warning", "verified")
            },
        }
        for r in runs
    ]


def stream_chat(kb, body, owner, cancel):
    key = (kb, body.thread or db.uid())
    with lock:
        if key in active or len(active) >= 3:
            raise HTTPException(409, "A response is already in progress")
        active.add(key)
    try:
        yield from run(kb, body, body.options(db.settings(owner)), cancel=cancel)
    finally:
        with lock:
            active.discard(key)


@app.post("/api/bases/{kb}/chat")
def chat(kb: str, body: Query, owner=Depends(scoped)):
    return list(stream_chat(kb, body, owner, threading.Event()))[-1]


@app.post("/api/bases/{kb}/chat/stream")
def streaming(kb: str, body: Query, owner=Depends(scoped)):
    if body.thread:
        db.one("select id from threads where id=? and kb=?", body.thread, kb)
    cancel = threading.Event()

    async def generate():
        it = stream_chat(kb, body, owner, cancel)
        try:
            async for item in iterate_in_threadpool(it):
                yield "data: " + json.dumps(item, ensure_ascii=False) + "\n\n"
        except Exception as exc:
            log.error("Stream error: %s", type(exc).__name__)
            yield (
                "data: "
                + json.dumps(
                    {
                        "type": "error",
                        "detail": "Chat interrupted. Check your thread or local inference.",
                    }
                )
                + "\n\n"
            )
        finally:
            cancel.set()
            if not it.gi_running:
                it.close()

    return StreamingResponse(
        generate(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


@app.post("/api/bases/{kb}/evaluations", status_code=202)
def start_evaluation(kb: str, body: Evaluation, owner=Depends(scoped)):
    def task(progress):
        result = evaluate(
            kb, db.settings(owner), body, lambda m, i, n: progress(f"{m} · {i}/{n}", 100 * i / n)
        )
        return result["id"]

    return submit(kb, task)


@app.get("/api/bases/{kb}/evaluations")
def evaluations(kb: str, owner=Depends(scoped)):
    return db.rows("select id,created from reports where kb=? order by created desc", kb)


@app.get("/api/bases/{kb}/evaluations/{rid}")
def report(kb: str, rid: str, download: bool = False, owner=Depends(scoped)):
    result = json.loads(db.one("select result from reports where kb=? and id=?", kb, rid)["result"])
    return JSONResponse(
        result,
        headers={"Content-Disposition": f'attachment; filename="knowledgeai-{rid}.json"'}
        if download
        else {},
    )
