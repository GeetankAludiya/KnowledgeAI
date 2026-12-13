import ast
import ipaddress
import math
import operator
import re
import socket
import sqlite3
import time
from pathlib import Path
from urllib.parse import urlsplit

import certifi
import urllib3
from langsmith import traceable

from .config import env
from .ingest import html_text

OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}


@traceable(run_type="tool")
def calculate(expr):
    if len(expr) > 128 or not re.fullmatch(r"[\d\s+*/%().-]+", expr):
        raise ValueError("Use a short arithmetic expression")
    try:
        tree = ast.parse(expr.strip(), mode="eval")

        def visit(node):
            match node:
                case ast.Constant(value=x) if type(x) in (int, float):
                    value = x
                case ast.BinOp(left=l, op=op, right=r) if type(op) in OPS:
                    a, b = visit(l), visit(r)
                    if isinstance(op, ast.Pow) and abs(b) > 12:
                        raise ValueError
                    value = OPS[type(op)](a, b)
                case ast.UnaryOp(op=op, operand=x) if type(op) in OPS:
                    value = OPS[type(op)](visit(x))
                case _:
                    raise ValueError
            if isinstance(value, complex) or abs(value) > 1e15 or not math.isfinite(value):
                raise ValueError
            return value

        return str(visit(tree.body))
    except (SyntaxError, ArithmeticError, ValueError, TypeError) as exc:
        raise ValueError("Invalid or out-of-range calculation") from exc


def public_target(url):
    u = urlsplit(url)
    if (
        u.scheme not in ("https", "http")
        or not u.hostname
        or u.username is not None
        or u.password is not None
        or u.port not in (None, 80, 443)
        or "\\" in url
        or any(ord(c) < 33 for c in url)
    ):
        raise ValueError("Use an ordinary public HTTP or HTTPS address")
    host = u.hostname.encode("idna").decode()
    port = u.port or (443 if u.scheme == "https" else 80)
    try:
        ips = [
            ipaddress.ip_address(x[4][0])
            for x in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        ]
    except OSError as exc:
        raise ValueError("Website address could not be resolved") from exc
    if not ips or any(
        not ip.is_global
        or ip.is_multicast
        or ip.is_reserved
        or (
            ip.version == 6
            and (
                ip.ipv4_mapped or ip.sixtofour or ip.teredo or ip in ipaddress.ip_network("64:ff9b::/96")
            )
        )
        for ip in ips
    ):
        raise ValueError("Private or reserved address blocked")
    # Prefer IPv4 on dual-stack networks with an unreachable IPv6 gateway.
    # All resolved addresses have passed the same public-address policy.
    return u, host, port, str(min(ips, key=lambda ip: ip.version))


@traceable(run_type="tool")
def website(url):
    u, host, port, ip = public_target(url)
    pool = (
        urllib3.HTTPSConnectionPool(
            ip,
            port,
            assert_hostname=host,
            server_hostname=host,
            cert_reqs="CERT_REQUIRED",
            ca_certs=certifi.where(),
        )
        if u.scheme == "https"
        else urllib3.HTTPConnectionPool(ip, port)
    )
    try:
        with pool:
            resp = pool.urlopen(
                "GET",
                (u.path or "/") + ("?" + u.query if u.query else ""),
                headers={"Host": host, "Accept-Encoding": "identity"},
                redirect=False,
                retries=False,
                preload_content=False,
                timeout=urllib3.Timeout(connect=5, read=10),
            )
            with resp:
                if (
                    resp.status != 200
                    or resp.headers.get("Content-Encoding", "identity") != "identity"
                    or not resp.headers.get("Content-Type", "")
                    .lower()
                    .startswith(("text/html", "text/plain"))
                ):
                    raise ValueError("Use a direct link to a public HTML or text page without redirects")
                data = resp.read(1_000_001, decode_content=False)
                if len(data) > 1_000_000:
                    raise ValueError("Web page exceeds 1 MB")
                return host, html_text(data.decode("utf-8", errors="replace"))
    except (OSError, urllib3.exceptions.HTTPError) as exc:
        raise ValueError("Could not fetch this public page securely") from exc


def analytics_config():
    tables = [
        s.strip() for s in env("ANALYTICS_TABLES").split(",") if re.fullmatch(r"[A-Za-z_]\w*", s.strip())
    ]
    return env("ANALYTICS_URL"), tables


def compile_sql(text, schema):
    """Only emit fixed query forms using identifiers from an inspected allowlist."""
    text = text.strip().lower()
    if text == "schema":
        return None
    m = re.fullmatch(
        r"(?:select )?(count|sum|avg|average|min|max|list|show)(?:\s*\(\s*(\*|\w+)\s*\)|\s+(?:of )?(\w+))?\s+(?:(?:from|in|of) )?(\w+)",
        text,
    )
    if not m:
        raise ValueError("Try count orders, average total in orders, list orders or schema")
    op, col, other, table = m.groups()
    col = col or other or "*"
    if (
        table not in schema
        or (col != "*" and col not in schema[table])
        or not re.fullmatch(r"\w+", table)
    ):
        raise ValueError("Table or column is not approved")
    op = "avg" if op == "average" else op
    field = "*" if col == "*" else f'"{col}"'
    if op not in ("list", "show"):
        if field == "*" and op != "count":
            raise ValueError("Choose a numeric column")
        field = f"{op.upper()}({field})"
    return f'SELECT {field} FROM "{table}" LIMIT 50'


@traceable(run_type="tool")
def analytics(text):
    url, tables = analytics_config()
    if not url or not tables:
        raise ValueError("Analytics disabled. Configure a read-only database and allowed tables.")
    if url.startswith("sqlite:///"):
        path = Path(url.removeprefix("sqlite:///")).resolve()
        conn = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=2)
        try:
            conn.execute("pragma query_only=on")
            conn.execute("pragma trusted_schema=off")
            conn.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 1_000_000)
            deadline = time.monotonic() + 2
            conn.set_progress_handler(lambda: int(time.monotonic() > deadline), 500)
            allowed = {
                r[0] for r in conn.execute("select name from sqlite_schema where type='table'")
            } & set(tables)
            schema = {
                t: [r[1] for r in conn.execute(f'pragma table_info("{t}")')] for t in sorted(allowed)
            }
            query = compile_sql(text, schema)
            if not query:
                return str(schema)[:3000]

            def authorizer(action, a, b, *_):
                return (
                    sqlite3.SQLITE_OK
                    if (
                        action == sqlite3.SQLITE_SELECT
                        or (action == sqlite3.SQLITE_READ and a in allowed)
                        or (
                            action == sqlite3.SQLITE_FUNCTION
                            and b in {"count", "min", "max", "sum", "avg"}
                        )
                    )
                    else sqlite3.SQLITE_DENY
                )

            conn.set_authorizer(authorizer)
            return query + "\n" + str(conn.execute(query).fetchall())[:3000]
        finally:
            conn.close()
    if not url.startswith("postgresql+psycopg://"):
        raise ValueError("Expected sqlite:/// or postgresql+psycopg://")
    from sqlalchemy import create_engine, inspect

    engine = create_engine(url, connect_args={"connect_timeout": 4}, hide_parameters=True)
    try:
        with engine.begin() as c:
            c.exec_driver_sql("SET TRANSACTION READ ONLY")
            c.exec_driver_sql("SET LOCAL statement_timeout = '2000ms'")
            c.exec_driver_sql("SET LOCAL search_path = public")
            inspector = inspect(c)
            schema = {
                t: [x["name"] for x in inspector.get_columns(t)]
                for t in tables
                if t in inspector.get_table_names()
            }
            query = compile_sql(text, schema)
            return (
                query + "\n" + str(c.exec_driver_sql(query).fetchall())[:3000]
                if query
                else str(schema)[:3000]
            )
    finally:
        engine.dispose()
