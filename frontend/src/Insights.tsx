import { useState, type FormEvent } from "react";
import {
  Search,
  SlidersHorizontal,
  GitCompareArrows,
  Workflow,
  ChevronRight,
  Play,
  ChartColumn,
  Check,
  ArrowRight,
  Database,
  ScanSearch,
  FileText,
  ShieldCheck,
  Sun,
  Moon,
} from "lucide-react";
import {
  ResponsiveContainer,
  CartesianGrid,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import {
  api,
  keys,
  modes,
  date,
  ms,
  type Workspace,
  type Config,
  type Doc,
  type Mode,
  type Trace,
  type Report,
  type Search as SearchData,
} from "./api";
import { Empty, ModeSelect, TraceList, useLoad, Download } from "./shared";
export function Playground({ w }: { w: Workspace }) {
  const [q, set] = useState(""),
    [mode, change] = useState(w.prefs.settings.mode),
    [k, top] = useState(w.prefs.settings.k),
    [fusion, rank] = useState(w.prefs.settings.fusion),
    [doc, choose] = useState(""),
    [page, filter] = useState(""),
    [results, save] = useState<SearchData[]>([]),
    [loading, wait] = useState(false);
  const docs = useLoad(
    () => api<Doc[]>(w.path + "/documents"),
    [w.path, w.version],
    w.error,
  );
  async function run(compare = false) {
    if (!q.trim()) return;
    wait(true);
    save([]);
    try {
      for (const m of compare ? keys : [mode]) {
        const result = await api<SearchData>(w.path + "/search", "POST", {
          question: q,
          mode: m,
          k,
          fusion,
          document: doc || null,
          page: page ? Number(page) : null,
        }).catch((e) => ({ mode: m, warning: e.message, hits: [], ms: 0 }));
        save((r) => [...r, result]);
      }
      await w.refresh();
    } catch (e) {
      w.error(e);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="heading">
        <div>
          <h1>Retrieval playground</h1>
          <p>Compare ranked evidence before sending it to a model.</p>
        </div>
      </div>
      <form
        className="card controls"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <div className="row wrap">
          <div className="find grow">
            <Search />
            <input
              value={q}
              maxLength={1500}
              onChange={(e) => set(e.target.value)}
              placeholder="Search the selected knowledge base"
              required
            />
          </div>
          <button className="primary" disabled={loading || !q.trim()}>
            <ScanSearch />
            Search
          </button>
          <button
            type="button"
            disabled={loading || !q.trim()}
            onClick={() => run(true)}
          >
            <GitCompareArrows />
            Compare all five
          </button>
        </div>
        <div className="fields">
          <label>
            Strategy
            <ModeSelect value={mode} onChange={change} />
          </label>
          <label>
            Top-K
            <input
              type="number"
              min={1}
              max={15}
              value={k}
              onChange={(e) => top(+e.target.value)}
            />
          </label>
          <label>
            RRF constant
            <input
              type="number"
              min={1}
              max={200}
              value={fusion}
              onChange={(e) => rank(+e.target.value)}
            />
          </label>
          <label>
            Source
            <select value={doc} onChange={(e) => choose(e.target.value)}>
              <option value="">All documents</option>
              {docs?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Page
            <input
              type="number"
              min={1}
              value={page}
              onChange={(e) => filter(e.target.value)}
              placeholder="All"
            />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={mode === "rerank" || mode === "agentic"}
            onChange={(e) => change(e.target.checked ? "rerank" : "hybrid")}
          />{" "}
          Rerank hybrid results
        </label>
      </form>
      {!loading && !results.length && (
        <Empty title="Inspect how search works" icon={<SlidersHorizontal />}>
          <p>
            Enter a question to see source passages, rankings and fusion scores.
          </p>
        </Empty>
      )}
      {loading && <div className="skeleton short" />}
      <div className="comparisons">
        {results.map((r) => (
          <div className="card" key={r.mode}>
            <div className="row between">
              <h2>{modes[r.mode]}</h2>
              <span className="badge">{ms(r.ms)}</span>
            </div>
            {r.warning && <p className="warntext">{r.warning}</p>}
            {!r.hits.length && <p>No matching passages.</p>}
            {r.hits.map((h, i) => (
              <details key={h.id} open={i === 0} className="hit">
                <summary>
                  <span className="number">{i + 1}</span>
                  <span className="grow">
                    {h.name} · p. {h.page}
                  </span>
                  <ChevronRight />
                </summary>
                <div className="scores">
                  <span>
                    Dense #{h.dense_rank || "—"} · {h.dense?.toFixed(3) || "—"}
                  </span>
                  <span>
                    BM25 #{h.sparse_rank || "—"} · {h.sparse?.toFixed(3) || "—"}
                  </span>
                  <span>RRF {h.rrf.toFixed(5)}</span>
                  <span>Final {h.score.toFixed(3)}</span>
                </div>
                <pre>{h.body}</pre>
                <small>{h.id}</small>
              </details>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
export function WorkflowPage({ w }: { w: Workspace }) {
  const runs = useLoad(
    () => api<Trace[]>(w.path + "/traces"),
    [w.version],
    w.error,
  );
  const [chosen, select] = useState("");
  const current = runs?.find((r) => r.id === chosen) || runs?.[0];
  return (
    <>
      <div className="heading">
        <div>
          <h1>Agent workflow</h1>
          <p>Follow routing decisions, tool results and evidence checks.</p>
        </div>
        <button className="primary" onClick={() => w.go("AI chat")}>
          Open AI chat <ArrowRight />
        </button>
      </div>
      {!current ? (
        <Empty title="No workflow runs yet" icon={<Workflow />}>
          <p>Send a question in AI chat to inspect its execution.</p>
        </Empty>
      ) : (
        <>
          <section className="card">
            <label>
              Conversation turn
              <select
                value={current.id}
                onChange={(e) => select(e.target.value)}
              >
                {runs!.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.question} · {date(r.created)}
                  </option>
                ))}
              </select>
            </label>
            <div className="scores big">
              <span>{current.intent}</span>
              <span>{ms(current.ms)} total</span>
              <span>{current.tokens} tokens</span>
              <span>{current.attempt} retries</span>
              <span>
                {current.verified ? "Verified" : "No verified answer"}
              </span>
            </div>
            <h2>Executed path</h2>
            <div className="graph">
              {current.trace.map((s, i) => (
                <div key={i} className="row">
                  {i > 0 && <ArrowRight />}
                  <div
                    className={
                      s.node === "correct" || s.node === "repair"
                        ? "node retry"
                        : "node"
                    }
                  >
                    <b>{s.node}</b>
                    <small>{ms(s.ms)}</small>
                  </div>
                </div>
              ))}
            </div>
            {current.warning && (
              <div className="warntext">{current.warning}</div>
            )}
          </section>
          <section className="card">
            <h2>Execution details</h2>
            <TraceList steps={current.trace} />
          </section>
        </>
      )}
    </>
  );
}
const percent = (n: number | null) =>
  n === null ? "—" : (100 * n).toFixed(1) + "%";
function ReportCharts({ report: r }: { report: Report }) {
  const latency = r.cases
    .map((c) => c.response_ms ?? c.retrieval_ms)
    .filter((x) => Number.isFinite(x));
  const buckets = [0, 10, 100, 500, 1000, 5000, 15000].map((v, i, all) => ({
    range: v >= 1000 ? v / 1000 + "s+" : v + "ms+",
    runs: latency.filter((t) => t >= v && t < (all[i + 1] ?? Infinity)).length,
  }));
  return (
    <>
      <div className="dashgrid">
        <section className="card">
          <h2>Retrieval quality</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={r.summary}
                margin={{ top: 20, left: -20, right: 3 }}
              >
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="mode" />
                <YAxis domain={[0, 1]} />
                <Tooltip contentStyle={{ background: "var(--card)" }} />
                <Legend />
                <Bar dataKey="recall" fill="#169461" radius={[4, 4, 0, 0]} />
                <Bar dataKey="mrr" fill="#8177c9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ndcg" fill="#e9aa4e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card">
          <h2>{r.spec.generate ? "Answer" : "Retrieval"} latency</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={buckets}
                margin={{ top: 20, left: -32, right: 5 }}
              >
                <XAxis dataKey="range" />
                <YAxis allowDecimals={false} />
                <Tooltip contentStyle={{ background: "var(--card)" }} />
                <Bar dataKey="runs" fill="#159569" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
      <section className="card">
        <div className="row between wrap">
          <h2>Benchmark results · K = {r.config.k}</h2>
          <Download report={r} />
        </div>
        <p>
          {r.cases.length} runs · {r.seconds} s ·{" "}
          {r.spec.generate
            ? "Answer scores use lexical proxies."
            : "Retrieval only. Answer metrics were not measured."}
        </p>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {[
                  "Mode",
                  "Precision",
                  "Recall",
                  "MRR",
                  "NDCG",
                  "Relevance",
                  "Retrieval",
                  "Errors",
                  ...(r.spec.generate
                    ? [
                        "Correctness",
                        "Answer relevance",
                        "Faithfulness",
                        "Grounded",
                        "Citations",
                        "Abstention",
                        "Response",
                        "Mean tokens",
                        "Retries",
                        "Tool success",
                      ]
                    : []),
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.summary.map((m) => (
                <tr key={m.mode}>
                  <td>{modes[m.mode]}</td>
                  {[
                    m.precision,
                    m.recall,
                    m.mrr,
                    m.ndcg,
                    m.context_relevance,
                  ].map((n, i) => (
                    <td key={i}>{percent(n)}</td>
                  ))}
                  <td>{ms(m.retrieval_ms ?? undefined)}</td>
                  <td>{percent(m.error)}</td>
                  {r.spec.generate && (
                    <>
                      {[
                        m.correctness,
                        m.answer_relevance,
                        m.faithfulness,
                        m.groundedness,
                        m.citation_correctness,
                        m.abstention,
                      ].map((n, i) => (
                        <td key={i}>{percent(n)}</td>
                      ))}
                      <td>{ms(m.response_ms ?? undefined)}</td>
                      <td>{m.tokens?.toFixed(1)}</td>
                      <td>{m.retries?.toFixed(2)}</td>
                      <td>{percent(m.tool_success)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card">
        <h2>Failed cases · {r.cases.filter((x) => x.failed).length}</h2>
        {r.cases
          .filter((x) => x.failed)
          .map((c) => (
            <details className="hit" key={c.mode + c.id}>
              <summary>
                {modes[c.mode]} · {c.id} · {c.question}
              </summary>
              <p>{c.reason || "Expected sources: " + c.expected.join(", ")}</p>
              <p>Retrieved {c.sources?.join(", ") || "none"}</p>
              {c.answer && <pre>{c.answer}</pre>}
              <small>Reference · {c.reference || "Abstain"}</small>
            </details>
          ))}
      </section>
    </>
  );
}
export function Evaluations({ w }: { w: Workspace }) {
  const list = useLoad(
    () => api<{ id: string; created: number }[]>(w.path + "/evaluations"),
    [w.version],
    w.error,
  );
  const [selected, set] = useState(""),
    [count, n] = useState(6),
    [generate, toggle] = useState(false),
    [mode, choose] = useState("all");
  const id = selected || list?.[0]?.id;
  const report = useLoad(
    () =>
      id
        ? api<Report>(w.path + "/evaluations/" + id)
        : Promise.resolve(undefined),
    [id],
    w.error,
  );
  return (
    <>
      <div className="heading">
        <div>
          <h1>Evaluations</h1>
          <p>
            Measure search and answer quality on the Northstar Works reference
            set.
          </p>
        </div>
      </div>
      <section className="card">
        <div className="row between wrap">
          <h2>Run benchmark</h2>
          <button
            className="link"
            disabled={w.busy}
            onClick={() => w.job(w.path + "/samples").catch(w.error)}
          >
            Import sample library <ArrowRight />
          </button>
        </div>
        <div className="fields bench">
          <label>
            Question set
            <select value={count} onChange={(e) => n(+e.target.value)}>
              {[6, 12, 24, 60, 120].map((v) => (
                <option key={v} value={v}>
                  {v} questions
                </option>
              ))}
            </select>
          </label>
          <label>
            Strategy
            <select value={mode} onChange={(e) => choose(e.target.value)}>
              <option value="all">All five modes</option>
              {keys.map((k) => (
                <option key={k} value={k}>
                  {modes[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={generate}
              onChange={(e) => toggle(e.target.checked)}
            />
            Generate answers
          </label>
          <button
            className="primary"
            disabled={w.busy}
            onClick={() => {
              set("");
              w.job(w.path + "/evaluations", {
                count,
                generate,
                modes: mode === "all" ? keys : [mode],
              }).catch(w.error);
            }}
          >
            <Play />
            Run evaluation
          </button>
        </div>
        <p>
          Requires all 12 sample files. Generation runs sequentially and may
          take several minutes.
        </p>
      </section>
      {report ? (
        <>
          <div className="row between wrap">
            <h2>Run history</h2>
            <select
              aria-label="Run history"
              value={id}
              onChange={(e) => set(e.target.value)}
            >
              {list?.map((item) => (
                <option key={item.id} value={item.id}>
                  {date(item.created)} · {item.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </div>
          <ReportCharts report={report} />
        </>
      ) : (
        <Empty title="No evaluation results yet" icon={<ChartColumn />}>
          <p>Run the benchmark to view measured results and failed cases.</p>
        </Empty>
      )}
    </>
  );
}
export function Settings({
  w,
  dark,
  setDark,
}: {
  w: Workspace;
  dark: boolean;
  setDark: (b: boolean) => void;
}) {
  const [c, set] = useState<Config>(w.prefs.settings);
  const edit = (k: keyof Config, v: string | number | boolean) =>
    set((x) => ({ ...x, [k]: v }));
  const numeric = (
    k: keyof Config,
    title: string,
    min: number,
    max: number,
    step = 1,
  ) => (
    <label key={k}>
      {title}
      <input
        type="number"
        required
        min={min}
        max={max}
        step={step}
        value={Number(c[k])}
        onChange={(e) => edit(k, +e.target.value)}
      />
    </label>
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/settings", "PUT", c);
      await w.refresh();
      w.toast("Settings saved");
    } catch (e) {
      w.error(e);
    }
  }
  return (
    <form className="settings" onSubmit={submit}>
      <div className="heading">
        <div>
          <h1>Settings</h1>
          <p>Configure this local session and its retrieval defaults.</p>
        </div>
        <button className="primary">
          <Check />
          Save changes
        </button>
      </div>
      <section className="card">
        <h2>
          <Database />
          Local inference
        </h2>
        <p>
          {w.prefs.ollama} · {w.health.online ? "Connected" : "Offline"} · Edit
          the host in .env and restart to change it.
        </p>
        <div className="fields">
          <label>
            Chat model
            <select
              value={c.model}
              onChange={(e) => edit("model", e.target.value)}
            >
              {[
                ...new Set([
                  c.model,
                  ...w.health.models.filter((x) => !x.includes("embed")),
                ]),
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Embedding model
            <input
              required
              value={c.embedding}
              list="models"
              onChange={(e) => edit("embedding", e.target.value)}
            />
            <datalist id="models">
              {w.health.models.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
          </label>
          {numeric("temperature", "Temperature", 0, 1, 0.05)}
          {numeric("window", "Context window", 1024, 8192)}
          {numeric("output", "Max output tokens", 32, 1500)}
        </div>
      </section>
      <section className="card">
        <h2>
          <FileText />
          Document processing
        </h2>
        <p>
          Changes apply to new files. Reindex existing documents to update their
          chunks or embeddings.
        </p>
        <div className="fields">
          <label>
            Chunking strategy
            <select
              value={c.strategy}
              onChange={(e) => edit("strategy", e.target.value)}
            >
              {["recursive", "fixed", "sentence", "token", "markdown"].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
          {numeric("size", "Chunk size", 40, 2500)}
          {numeric("overlap", "Overlap", 0, 1000)}
        </div>
      </section>
      <section className="card">
        <h2>
          <ScanSearch />
          Retrieval and verification
        </h2>
        <div className="fields">
          <label>
            Default mode
            <ModeSelect
              value={c.mode}
              onChange={(v: Mode) => edit("mode", v)}
            />
          </label>
          {numeric("k", "Top-K", 1, 15)}
          {numeric("fusion", "RRF constant", 1, 200)}
          {numeric("threshold", "Cosine threshold", 0, 1, 0.01)}
          {numeric("diversity", "Diversity penalty", 0, 0.8, 0.01)}
          {numeric("context", "Context characters", 400, 16000)}
          {numeric("retries", "Corrective retries", 0, 2)}
          <label className="check">
            <input
              type="checkbox"
              checked={c.multihop}
              onChange={(e) => edit("multihop", e.target.checked)}
            />
            Multi-hop retrieval
          </label>
        </div>
      </section>
      <section className="card">
        <h2>
          <ShieldCheck />
          Storage and privacy
        </h2>
        <p>
          {w.prefs.storage} · Maximum upload {w.prefs.max_mb} MB · SQL analytics{" "}
          {w.prefs.analytics ? "enabled" : "disabled"}
        </p>
        <div className="fields">
          {numeric("upload_mb", "File size limit (MB)", 1, w.prefs.max_mb)}
        </div>
        <p>
          LangSmith{" "}
          {w.prefs.tracing
            ? "enabled · content can leave this device"
            : "disabled · tracing stays local"}
          . Storage path, maximum upload size and external connections are
          controlled in .env.
        </p>
        <div className="row between foot">
          <strong>Appearance</strong>
          <button type="button" onClick={() => setDark(!dark)}>
            {dark ? <Sun /> : <Moon />}Use {dark ? "light" : "dark"} theme
          </button>
        </div>
      </section>
    </form>
  );
}
