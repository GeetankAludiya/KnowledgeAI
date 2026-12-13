import csv
import io
import json
import re
import time
import zipfile
from pathlib import Path

import numpy as np
from bs4 import BeautifulSoup

from . import inference
from .config import MAX_BYTES, env
from .db import db, digest, event, one, rows, uid

FORMATS = {".pdf", ".txt", ".md", ".markdown", ".docx", ".csv", ".xlsx", ".json", ".html", ".htm"}


def filename(name):
    if (
        not name
        or len(name) > 180
        or re.search(r"[:/\\\x00-\x1f]", name)
        or name.startswith(".")
        or Path(name).suffix.lower() not in FORMATS
    ):
        raise ValueError("Use a supported document type and a plain file name")
    return name


def html_text(text):
    soup = BeautifulSoup(text, "html.parser")
    for n in soup(["script", "style", "iframe", "object", "noscript", "form", "svg", "template"]):
        n.decompose()
    return soup.get_text("\n", strip=True)


def parse(name, data):
    ext = Path(filename(name)).suffix.lower()
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("File is empty or over the upload limit")
    raw = io.BytesIO(data)
    pages = []
    if ext in (".xlsx", ".docx"):
        with zipfile.ZipFile(raw) as archive:
            members = archive.infolist()
            if (
                len(members) > 2000
                or sum(x.file_size for x in members) > 40_000_000
                or any("vbaproject" in x.filename.lower() for x in members)
            ):
                raise ValueError("Office archive exceeds safety limits or contains macros")
        raw.seek(0)
    if ext == ".pdf":
        from pypdf import PdfReader

        if not data.startswith(b"%PDF-"):
            raise ValueError("Invalid PDF signature")
        pdf = PdfReader(raw)
        if pdf.is_encrypted or len(pdf.pages) > 300:
            raise ValueError("Use an unencrypted PDF of up to 300 pages")
        for p in pdf.pages:
            pages.append(p.extract_text() or "")
        if not any(t.strip() for t in pages) and env("OCR_ENABLED").lower() == "true":
            import subprocess
            import tempfile

            with tempfile.TemporaryDirectory() as d:
                file = Path(d) / "scan.pdf"
                file.write_bytes(data)
                for i in range(1, min(len(pages), 20) + 1):
                    img = subprocess.run(
                        [
                            "pdftoppm",
                            "-scale-to",
                            "1800",
                            "-f",
                            str(i),
                            "-l",
                            str(i),
                            "-singlefile",
                            "-png",
                            str(file),
                        ],
                        check=True,
                        capture_output=True,
                        timeout=25,
                    )
                    pages[i - 1] = subprocess.run(
                        ["tesseract", "stdin", "stdout"],
                        input=img.stdout,
                        capture_output=True,
                        timeout=40,
                        check=True,
                    ).stdout.decode()
    elif ext == ".docx":
        from docx import Document

        doc = Document(raw)
        pages = [
            "\n".join(
                [p.text for p in doc.paragraphs]
                + [" | ".join(c.text for c in r.cells) for t in doc.tables for r in t.rows]
            )
        ]
    elif ext == ".xlsx":
        from openpyxl import load_workbook

        book = load_workbook(raw, read_only=True, data_only=True, keep_links=False)
        try:
            for sheet in book:
                if (sheet.max_row or 1) * (sheet.max_column or 1) > 250000:
                    raise ValueError("Sheet exceeds cell limit")
                body = "\n".join(
                    " | ".join(str(v) if v is not None else "" for v in row) for row in sheet.values
                )
                pages.append(sheet.title + "\n" + body if body.strip() else "")
        finally:
            book.close()
    else:
        text = data.decode("utf-8-sig")
        if "\x00" in text or data.startswith((b"MZ", b"PK\x03\x04", b"%PDF-")):
            raise ValueError("Binary content in a text document")
        if ext == ".json":
            text = json.dumps(json.loads(text), indent=2, ensure_ascii=False)
        elif ext == ".csv":
            text = "\n".join(" | ".join(row) for row in csv.reader(io.StringIO(text)))
        elif ext in (".html", ".htm"):
            text = html_text(text)
        pages = [text]
    pages = [re.sub(r"[^\S\n]+", " ", t.replace("\r", "\n").replace("\x00", "")).strip() for t in pages]
    if not any(pages):
        raise ValueError("No extractable text. For scans, enable OCR with Poppler and Tesseract.")
    if sum(map(len, pages)) > 1_000_000:
        raise ValueError("Extracted text exceeds one million characters")
    return pages


def split(text, cfg):
    size, overlap = cfg.size, cfg.overlap
    if cfg.strategy == "token":
        tokens = list(re.finditer(r"\w+|[^\s\w]", text))
        for i in range(0, len(tokens), size - overlap):
            yield text[tokens[i].start() : tokens[min(len(tokens), i + size) - 1].end()]
            if i + size >= len(tokens):
                break
        return
    boundaries = {
        "recursive": [r"\n\n", r"\n", r"(?<=[.!?])\s+", r" "],
        "sentence": [r"(?<=[.!?])\s+"],
        "markdown": [r"\n(?=#{1,6} )", r"\n\n", r"\n", r" "],
    }
    pos = 0
    while pos < len(text):
        end = pos + size
        if end < len(text):
            start = pos + max(overlap + 1, size // 2)
            for pattern in boundaries.get(cfg.strategy, []):
                matches = list(re.finditer(pattern, text[start:end]))
                if matches:
                    end = start + matches[-1].end()
                    break
        part = text[pos:end].strip()
        if part:
            yield part
        if end >= len(text):
            break
        pos = end - overlap


def ingest(kb, name, data, cfg, origin="", replace=None, progress=None):
    start = time.perf_counter()
    filename(name)
    if len(data) > MAX_BYTES:
        raise ValueError("Upload size exceeded")
    h = digest(data)
    found = rows("select id,name from docs where kb=? and hash=?", kb, h)
    if found and not replace:
        return found[0] | {"duplicate": True}
    if replace:
        one("select id from docs where kb=? and id=?", kb, replace)

    def update(stage, percent):
        if progress:
            progress(stage, percent)

    update("Extracting text", 5)
    try:
        pages = parse(name, data)
    except (ValueError, UnicodeError) as exc:
        raise ValueError(str(exc)[:190]) from exc
    except Exception as exc:
        raise ValueError(
            "Could not parse document. Check its format, encryption and OCR prerequisites."
        ) from exc
    entries = []
    for page, body in enumerate(pages, 1):
        for part in split(body, cfg):
            if len(entries) >= 1000 or len(part) > 16000:
                raise ValueError("Too many chunks or an oversized token span. Adjust chunk settings.")
            entries.append((page, part))
    if not entries:
        raise ValueError("No indexable chunks")
    cache = {
        r["body"]: r["vec"]
        for r in rows(
            "select body,vec from chunks join docs on docs.id=doc where kb=? and embedding=? and vec is not null",
            kb,
            cfg.embedding,
        )
    }
    pending = list(dict.fromkeys(t for _, t in entries if t not in cache))
    warning = None
    for i in range(0, len(pending), 8):
        batch = pending[i : i + 8]
        update("Embedding passages", 10 + int(80 * i / len(pending)))
        try:
            for t, v in zip(batch, inference.embed(batch, cfg.embedding), strict=True):
                cache[t] = np.asarray(v, dtype=np.float32).tobytes()
        except RuntimeError as exc:
            if replace:
                raise
            warning = str(exc) + " Sparse search remains available. Reindex to restore vectors."
            break
    doc = replace or uid()
    update("Saving index", 94)
    now = time.time()
    with db() as c:
        if replace:
            c.execute("delete from chunks where doc=?", (doc,))
            c.execute(
                "update docs set config=?,created=? where id=? and kb=?",
                (cfg.model_dump_json(), now, doc, kb),
            )
        else:
            c.execute(
                "insert into docs values(?,?,?,?,?,?,?,?,?)",
                (doc, kb, name, h, len(data), origin, now, cfg.model_dump_json(), data),
            )
        c.executemany(
            "insert into chunks values(?,?,?,?,?,?,?)",
            [(uid(), doc, p, i, t, cfg.embedding, cache.get(t)) for i, (p, t) in enumerate(entries)],
        )
    event(kb, "Reindexed" if replace else "Indexed", name, (time.perf_counter() - start) * 1000)
    update("Complete", 100)
    return {"id": doc, "name": name, "chunks": len(entries), "duplicate": False, "warning": warning}
