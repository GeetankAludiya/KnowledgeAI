import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, model_validator

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")


def env(key, default=""):
    return os.getenv(key) or default


STORE = (ROOT / env("KNOWLEDGE_STORAGE", "storage/runtime")).resolve()
STORE.mkdir(parents=True, exist_ok=True)
BASE = env("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
# Ollama binds IPv4 on the supported Windows setup. Avoid repeated IPv6 fallback.
BASE = BASE.replace("http://localhost:", "http://127.0.0.1:")
TIMEOUT = int(env("REQUEST_TIMEOUT", "120"))
MAX_BYTES = int(env("MAX_UPLOAD_MB", "12")) * 1024 * 1024
TRACING = env("LANGSMITH_TRACING").lower() == "true" and bool(env("LANGSMITH_API_KEY"))
os.environ["LANGSMITH_TRACING"] = "true" if TRACING else "false"
os.environ["LANGCHAIN_TRACING_V2"] = os.environ["LANGSMITH_TRACING"]
Mode = Literal["dense", "sparse", "hybrid", "rerank", "agentic"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, validate_default=True)


class Settings(Strict):
    model: str = Field(default=env("OLLAMA_MODEL", "qwen3:1.7b"), pattern=r"^[\w./:-]{1,100}$")
    embedding: str = Field(
        default=env("OLLAMA_EMBEDDING_MODEL", "nomic-embed-text"), pattern=r"^[\w./:-]{1,100}$"
    )
    temperature: float = Field(default=float(env("LLM_TEMPERATURE", "0.1")), ge=0, le=1)
    window: int = Field(default=int(env("LLM_CONTEXT_WINDOW", "3072")), ge=1024, le=8192)
    output: int = Field(default=int(env("LLM_MAX_TOKENS", "384")), ge=32, le=1500)
    size: int = Field(default=int(env("CHUNK_SIZE", "800")), ge=40, le=2500)
    overlap: int = Field(default=int(env("CHUNK_OVERLAP", "120")), ge=0, le=1000)
    strategy: Literal["fixed", "recursive", "sentence", "markdown", "token"] = "recursive"
    mode: Mode = "agentic"
    k: int = Field(default=int(env("TOP_K", "4")), ge=1, le=15)
    fusion: int = Field(default=60, ge=1, le=200)
    threshold: float = Field(default=0.46, ge=0, le=1)
    context: int = Field(default=4200, ge=400, le=16000)
    retries: int = Field(default=1, ge=0, le=2)
    diversity: float = Field(default=0.18, ge=0, le=0.8)
    multihop: bool = True
    upload_mb: int = Field(default=MAX_BYTES // 1048576, ge=1, le=MAX_BYTES // 1048576)

    @model_validator(mode="after")
    def validate_limits(self):
        if self.overlap >= self.size or self.output >= self.window - 384:
            raise ValueError("Overlap must be less than chunk size. Leave 384 or more tokens for input.")
        return self


class Name(Strict):
    name: str = Field(min_length=1, max_length=80)


class Link(Strict):
    url: str = Field(min_length=8, max_length=1600)


class Query(Strict):
    question: str = Field(min_length=1, max_length=1500)
    mode: Mode | None = None
    k: int | None = Field(None, ge=1, le=15)
    fusion: int | None = Field(None, ge=1, le=200)
    document: str | None = None
    page: int | None = Field(None, ge=1)
    model: str | None = Field(None, pattern=r"^[\w./:-]{1,100}$")
    thread: str | None = None

    def options(self, cfg):
        return Settings.model_validate(
            cfg.model_dump()
            | self.model_dump(include={"mode", "k", "fusion", "model"}, exclude_none=True)
        )


class Evaluation(Strict):
    modes: list[Mode] = Field(
        default=["dense", "sparse", "hybrid", "rerank", "agentic"], min_length=1, max_length=5
    )
    count: int = Field(default=6, ge=1, le=120)
    generate: bool = False
