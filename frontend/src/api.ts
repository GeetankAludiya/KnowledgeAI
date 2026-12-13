export const modes = {
  dense: "Dense",
  sparse: "BM25",
  hybrid: "Hybrid",
  rerank: "Hybrid + reranking",
  agentic: "Agentic hybrid",
};
export type Mode = keyof typeof modes;
export const keys = Object.keys(modes) as Mode[];
export type Base = {
  name: string;
  id: string;
  documents: number;
  chunks: number;
  conversations: number;
};
export type Doc = {
  id: string;
  name: string;
  created: number;
  bytes: number;
  hash: string;
  chunks: number;
  vectors: number;
  embedding: string;
  origin: string;
};
export type Passage = {
  id: string;
  doc: string;
  name: string;
  body: string;
  part: number;
  page: number;
  number?: number;
  embedding: string;
  dense_rank?: number;
  sparse_rank?: number;
  dense?: number;
  sparse?: number;
  rrf: number;
  score: number;
  origin?: string;
};
export type Search = {
  hits: Passage[];
  warning?: string;
  mode: Mode;
  ms: number;
};
export type Config = {
  model: string;
  embedding: string;
  temperature: number;
  window: number;
  output: number;
  size: number;
  overlap: number;
  strategy: string;
  mode: Mode;
  k: number;
  fusion: number;
  threshold: number;
  context: number;
  retries: number;
  diversity: number;
  multihop: boolean;
  upload_mb: number;
};
export type Preferences = {
  settings: Config;
  ollama: string;
  tracing: boolean;
  storage: string;
  max_mb: number;
  analytics: boolean;
};
export type Health = { online: boolean; models: string[]; status: string };
export type Dashboard = {
  bases: Base[];
  recent: {
    base: string;
    label: string;
    kind: string;
    created: number;
    ms: number;
  }[];
  stats: Record<string, { average: number; n: number }>;
  chart: {
    day: string;
    documents: number;
    answers: number;
    searches: number;
  }[];
};
export type Step = {
  node: string;
  detail: string;
  ms: number;
  attempt: number;
};
export type Trace = {
  id: string;
  question: string;
  created: number;
  trace: Step[];
  ms: number;
  attempt: number;
  tokens: number;
  intent: string;
  verified: boolean;
  warning: string;
};
export type Answer = Trace & {
  thread: string;
  answer: string;
  citations: Passage[];
  model: string;
  fallback: boolean;
};
export type Turn = { question: string; result: Answer };
export type Thread = {
  id: string;
  title: string;
  created: number;
  messages: number;
};
export type Progress = {
  state: string;
  percent: number;
  stage: string;
  result?:
    | { name: string; warning?: string; error?: string; duplicate?: boolean }[]
    | string;
};
export type Report = {
  id: string;
  created: number;
  seconds: number;
  spec: { count: number; generate: boolean };
  config: Config;
  summary: ({ mode: Mode } & Record<string, number | null>)[];
  cases: {
    mode: Mode;
    id: string;
    category: string;
    question: string;
    failed: boolean;
    error: number;
    reason: string;
    sources: string[];
    expected: string[];
    answer: string;
    reference: string;
    retrieval_ms: number;
    response_ms?: number;
  }[];
};
export const date = (ts: number) =>
  new Date(ts * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const ms = (value?: number) =>
  value == null
    ? "—"
    : value >= 1000
      ? (value / 1000).toFixed(2) + " s"
      : Math.round(value) + " ms";
export const size = (n: number) =>
  n > 1048576
    ? (n / 1048576).toFixed(1) + " MB"
    : Math.max(1, Math.round(n / 1024)) + " KB";
const key = "knowledgeai.session";
let token = localStorage.getItem(key) || "";
export async function session() {
  if (!token) {
    const r = await fetch("/api/session", { method: "POST" });
    if (!r.ok) throw Error("Cannot create a local session. Check the API.");
    token = (await r.json()).token;
    localStorage.setItem(key, token);
  }
}
export async function request(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
) {
  const form = body instanceof FormData;
  const res = await fetch("/api" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      ...(body && !form ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({ detail: res.statusText }));
    if (res.status === 401) {
      localStorage.removeItem(key);
      token = "";
    }
    throw Error(
      Array.isArray(d.detail)
        ? d.detail.map((x: { msg: string }) => x.msg).join(" · ")
        : d.detail || "Request failed",
    );
  }
  return res;
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  return (await request(path, method, body)).json();
}
export async function* stream(
  path: string,
  body: unknown,
  signal: AbortSignal,
) {
  const r = await request(path, "POST", body, signal);
  const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop()!;
    for (const part of parts)
      if (part.startsWith("data: ")) yield JSON.parse(part.slice(6));
  }
}
export type Page =
  | "Overview"
  | "AI chat"
  | "Knowledge bases"
  | "Retrieval"
  | "Agent workflow"
  | "Evaluations"
  | "Settings";
export type Workspace = {
  base?: Base;
  path: string;
  go: (page: Page) => void;
  refresh: () => Promise<void>;
  prefs: Preferences;
  health: Health;
  toast: (s: string) => void;
  error: (e: unknown) => void;
  job: (route: string, body?: unknown) => Promise<void>;
  busy: boolean;
  version: number;
  create: () => void;
};
