import hashlib
import json
import secrets
import sqlite3
import time
from contextlib import contextmanager

from fastapi import HTTPException

from .config import STORE, Settings


def uid():
    return secrets.token_hex(16)


def digest(data):
    return hashlib.sha256(data).hexdigest()


@contextmanager
def db():
    con = sqlite3.connect(STORE / "workspace.sqlite3", timeout=12)
    con.row_factory = sqlite3.Row
    con.execute("pragma foreign_keys=ON")
    try:
        with con:
            yield con
    finally:
        con.close()


def init():
    with db() as c:
        c.executescript("""
        pragma journal_mode=WAL;
        create table if not exists owners(id text primary key,settings text not null);
        create table if not exists bases(id text primary key,owner text references owners on delete cascade,name text,created real,unique(owner,name));
        create table if not exists docs(id text primary key,kb text references bases on delete cascade,name text,hash text,bytes integer,origin text,created real,config text,raw blob,unique(kb,hash));
        create table if not exists chunks(id text primary key,doc text references docs on delete cascade,page integer,part integer,body text,embedding text,vec blob);
        create index if not exists chunk_doc on chunks(doc);
        create table if not exists threads(id text primary key,kb text references bases on delete cascade,title text,summary text,created real);
        create table if not exists turns(id text primary key,thread text references threads on delete cascade,question text,result text,created real);
        create index if not exists turn_thread on turns(thread,created);
        create table if not exists events(kb text references bases on delete cascade,kind text,label text,ms real,created real);
        create table if not exists reports(id text primary key,kb text references bases on delete cascade,created real,result text);
        """)

        # Earlier workspaces had activity labels but no per-thread ownership.
        if "thread" not in {r[1] for r in c.execute("pragma table_info(events)")}:
            c.execute(
                "alter table events add column thread text references threads(id) on delete cascade"
            )
        c.execute("create index if not exists event_thread on events(thread)")


def rows(sql, *args):
    with db() as c:
        return [dict(r) for r in c.execute(sql, args)]


def one(sql, *args):
    r = rows(sql, *args)
    if not r:
        raise HTTPException(404, "Resource not found in this workspace")
    return r[0]


def write(sql, *args):
    with db() as c:
        c.execute(sql, args)


def create_session():
    token = secrets.token_urlsafe(32)
    owner = digest(token.encode())
    write("insert into owners values(?,?)", owner, Settings().model_dump_json())
    return token


def settings(owner):
    return Settings.model_validate_json(one("select settings from owners where id=?", owner)["settings"])


def event(kb, kind, label, ms=0, thread=None):
    write(
        "insert into events (kb,kind,label,ms,created,thread) values(?,?,?,?,?,?)",
        kb,
        kind,
        label,
        round(ms, 2),
        time.time(),
        thread,
    )


def new_thread(kb, title):
    tid = uid()
    write("insert into threads values(?,?,?,?,?)", tid, kb, title[:85], "", time.time())
    return tid


def memory(tid, kb):
    t = one("select summary from threads where kb=? and id=?", kb, tid)
    rec = rows("select question,result from turns where thread=? order by created desc limit 4", tid)
    history = [
        {"q": x["question"][:280], "a": json.loads(x["result"])["answer"][:400]} for x in reversed(rec)
    ]
    return t["summary"], history


def save_turn(tid, question, result):
    with db() as c:
        c.execute(
            "insert into turns values(?,?,?,?,?)",
            (uid(), tid, question, json.dumps(result), time.time()),
        )
        prev = c.execute(
            "select question,result from turns where thread=? order by created desc limit 1 offset 4",
            (tid,),
        ).fetchone()
        if prev:
            gist = (
                prev["question"][:100]
                + " → "
                + json.loads(prev["result"])["answer"].split(". ")[0][:160]
            )
            c.execute(
                "update threads set summary=substr(summary||char(10)||?,-900) where id=?", (gist, tid)
            )
