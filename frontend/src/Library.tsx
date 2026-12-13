import { useState, useRef } from "react";
import {
  LibraryBig,
  FileText,
  Layers3,
  MessagesSquare,
  Plus,
  ArrowUpRight,
  UploadCloud,
  Link2,
  Search,
  Trash2,
  RefreshCw,
  File,
  CheckCircle2,
  ArrowRight,
  Activity,
  MessageSquarePlus,
  Clock3,
  Database,
  Box,
  ChevronRight,
} from "lucide-react";
import {
  CartesianGrid,
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  api,
  date,
  size,
  ms,
  type Workspace,
  type Base,
  type Dashboard,
  type Doc,
  type Passage,
} from "./api";
import { Empty, Modal, useLoad } from "./shared";
export function Overview({
  w,
  dash,
  demo,
  choose,
}: {
  w: Workspace;
  dash: Dashboard;
  demo: () => void;
  choose: (id: string) => void;
}) {
  const [days, setDays] = useState(7);
  const count = (field: "documents" | "chunks" | "conversations") =>
    dash.bases.reduce((a, b) => a + b[field], 0);
  const data = Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - days + i + 1);
    const iso = [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
    return {
      documents: 0,
      answers: 0,
      searches: 0,
      ...dash.chart.find((r) => r.day === iso),
      day: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
    };
  });
  const cards = [
    ["Knowledge bases", dash.bases.length, LibraryBig, "iris"],
    ["Documents", count("documents"), FileText, "sky"],
    ["Indexed chunks", count("chunks"), Layers3, "amber"],
    ["Conversations", count("conversations"), MessagesSquare, "jade"],
  ] as const;
  return (
    <>
      <div className="heading">
        <div>
          <h1>Workspace overview</h1>
          <p>Activity and performance across your knowledge bases.</p>
        </div>
        <div className="row wrap">
          <button onClick={w.base ? () => w.go("Knowledge bases") : w.create}>
            <Plus />
            {w.base ? "Add documents" : "New knowledge base"}
          </button>
          <button className="primary" onClick={() => w.go("AI chat")}>
            <MessageSquarePlus />
            New chat
          </button>
        </div>
      </div>
      <div className="metrics">
        {cards.map(([title, n, Icon, tone]) => (
          <div className="card metric" key={title}>
            <span className={"tile " + tone}>
              <Icon />
            </span>
            <div>
              <span>{title}</span>
              <strong>{n.toLocaleString()}</strong>
            </div>
          </div>
        ))}
      </div>
      {!count("documents") && (
        <div className="hero">
          <div>
            <div className="eyebrow">SAMPLE LIBRARY</div>
            <h2>Explore Northstar Works</h2>
            <p>
              Try cited answers, compare search methods and run evaluations with
              12 documents from a fictional company.
            </p>
            <button className="primary" disabled={w.busy} onClick={demo}>
              Load sample library <ArrowRight />
            </button>
          </div>
          <img src="/library.svg" alt="" />
        </div>
      )}
      <div className="dashgrid">
        <section className="card">
          <div className="row between">
            <h2>Workspace activity</h2>
            <select
              className="compact"
              aria-label="Activity range"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </div>
          <div className="legend">
            <span>Documents</span>
            <span>Searches</span>
            <span>Answers</span>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ top: 8, left: -28, right: 17, bottom: 0 }}
              >
                <defs>
                  {["#159569", "#7477da", "#e8a340"].map((c, i) => (
                    <linearGradient
                      id={"fill" + i}
                      key={i}
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={c} stopOpacity={0.19} />
                      <stop offset="100%" stopColor={c} stopOpacity={0.01} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid
                  stroke="var(--line)"
                  vertical={false}
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={15}
                  tickMargin={10}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  domain={[0, (v: number) => Math.max(4, Math.ceil(v * 1.1))]}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                  }}
                />
                {["documents", "searches", "answers"].map((k, i) => (
                  <Area
                    key={k}
                    type="monotone"
                    dataKey={k}
                    stroke={["#159569", "#7477da", "#e8a340"][i]}
                    fill={"url(#fill" + i + ")"}
                    strokeWidth={2.5}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card">
          <h2>System health</h2>
          <div className="healthlist">
            <div>
              <ServerIcon />
              <span>Ollama</span>
              <b className={w.health.online ? "badge" : "badge warn"}>
                {w.health.online ? "Connected" : "Offline"}
              </b>
            </div>
            <div>
              <Database />
              <span>Workspace database</span>
              <b
                className={"badge " + (w.health.status === "ok" ? "" : "warn")}
              >
                {w.health.status === "ok" ? "Online" : "Offline"}
              </b>
            </div>
            <div>
              <Box />
              <span>Chat model</span>
              <b>{w.prefs.settings.model}</b>
            </div>
            <div>
              <Activity />
              <span>Avg. retrieval</span>
              <b>{ms(dash.stats.Retrieved?.average)}</b>
            </div>
            <div>
              <Clock3 />
              <span>Avg. response</span>
              <b>{ms(dash.stats.Answered?.average)}</b>
            </div>
          </div>
        </section>
      </div>
      <div className="dashgrid">
        <section className="card">
          <h2>Recent activity</h2>
          {!dash.recent.length ? (
            <Empty title="No activity yet">
              <p>New uploads and questions will appear here.</p>
            </Empty>
          ) : (
            dash.recent.slice(0, 5).map((r, i) => (
              <div key={i} className="activity row">
                <span className="tile tiny jade">
                  {r.kind === "Answered" ? (
                    <MessagesSquare />
                  ) : r.kind === "Retrieved" ? (
                    <Search />
                  ) : (
                    <FileText />
                  )}
                </span>
                <div className="grow">
                  <strong>{r.label}</strong>
                  <small>
                    {r.kind} · {r.base}
                  </small>
                </div>
                <small>{date(r.created)}</small>
              </div>
            ))
          )}
        </section>
        <section className="card">
          <div className="row between">
            <h2>Knowledge bases</h2>
            <button
              className="icon"
              title="New knowledge base"
              onClick={w.create}
            >
              <Plus />
            </button>
          </div>
          {!dash.bases.length ? (
            <Empty title="No libraries yet">
              <button onClick={w.create}>Create your first base</button>
            </Empty>
          ) : (
            dash.bases.map((b) => (
              <button
                key={b.id}
                className="baseitem"
                onClick={() => {
                  choose(b.id);
                  w.go("Knowledge bases");
                }}
              >
                <span className="tile iris">
                  <LibraryBig />
                </span>
                <span className="grow">
                  {b.name}
                  <small>
                    {b.documents} documents · {b.chunks} chunks
                  </small>
                </span>
                <ArrowUpRight />
              </button>
            ))
          )}
          {count("documents") > 0 && (
            <button className="link" onClick={() => w.go("Retrieval")}>
              Compare retrieval modes <ChevronRight />
            </button>
          )}
        </section>
      </div>
    </>
  );
}
function ServerIcon() {
  return (
    <span className="servericon">
      <Activity />
    </span>
  );
}
export function Library({
  w,
  bases,
  choose,
}: {
  w: Workspace;
  bases: Base[];
  choose: (id: string) => void;
}) {
  const [query, set] = useState(""),
    [url, setUrl] = useState(""),
    [web, setWeb] = useState(false),
    [preview, show] = useState<Doc>(),
    [filter, setFilter] = useState("all"),
    [drag, dragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const docs = useLoad(
    () => api<Doc[]>(w.path + "/documents"),
    [w.version, w.path],
    w.error,
  );
  const shown = docs?.filter(
    (d) =>
      d.name.toLowerCase().includes(query.toLowerCase()) &&
      (filter === "all" || d.name.toLowerCase().endsWith("." + filter)),
  );
  function upload(files: FileList | null) {
    if (!files?.length || w.busy) return;
    const body = new FormData();
    for (const file of files) body.append("files", file);
    w.job(w.path + "/documents", body).catch(w.error);
  }
  async function remove(doc?: Doc) {
    if (
      !confirm(
        doc
          ? "Delete " +
              doc.name +
              " and its search index? Existing chat excerpts are retained."
          : "Delete this knowledge base, all documents, conversations and evaluations?",
      )
    )
      return;
    try {
      await api(w.path + (doc ? "/documents/" + doc.id : ""), "DELETE");
      await w.refresh();
      w.toast("Removed successfully");
    } catch (e) {
      w.error(e);
    }
  }
  return (
    <>
      <div className="heading">
        <div>
          <h1>Knowledge bases</h1>
          <p>Manage sources and inspect the passages used in answers.</p>
        </div>
        <button className="primary" onClick={w.create}>
          <Plus />
          New knowledge base
        </button>
      </div>
      <div className="row wrap tabs">
        {bases.map((b) => (
          <button
            key={b.id}
            className={b.id === w.base?.id ? "chosen" : ""}
            onClick={() => choose(b.id)}
          >
            <LibraryBig />
            {b.name} <small>{b.documents}</small>
          </button>
        ))}
      </div>
      <div
        className={"drop " + (drag ? "drag" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          dragging(true);
        }}
        onDragLeave={() => dragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          dragging(false);
          upload(e.dataTransfer.files);
        }}
      >
        <span className="tile jade">
          <UploadCloud />
        </span>
        <div className="grow">
          <h3>Drop documents here</h3>
          <p>
            PDF, TXT, MD, DOCX, CSV, XLSX, JSON or HTML ·{" "}
            {w.prefs.settings.upload_mb} MB each
          </p>
        </div>
        <div className="row wrap">
          <button onClick={() => setWeb(true)} disabled={w.busy}>
            <Link2 />
            Add URL
          </button>
          <button
            className="primary"
            disabled={w.busy}
            onClick={() => input.current?.click()}
          >
            Browse files
          </button>
        </div>
        <input
          hidden
          type="file"
          multiple
          accept=".md,.markdown,.txt,.csv,.json,.pdf,.docx,.xlsx,.html,.htm"
          ref={input}
          onChange={(e) => {
            upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <section className="card">
        <div className="row between wrap">
          <h2>
            Documents <span className="count">{docs?.length || 0}</span>
          </h2>
          <div className="row wrap">
            <div className="find">
              <Search />
              <input
                aria-label="Search documents"
                placeholder="Search documents"
                value={query}
                onChange={(e) => set(e.target.value)}
              />
            </div>
            <select
              aria-label="File type"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">All types</option>
              {[
                ...new Set(
                  docs?.map((d) => d.name.split(".").pop()!.toLowerCase()),
                ),
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
        </div>
        {!docs ? (
          <div className="skeleton" />
        ) : !shown?.length ? (
          <Empty
            icon={<File />}
            title={
              docs.length ? "No matching files" : "Add your first document"
            }
          >
            <p>
              {docs.length
                ? "Adjust the search or file type."
                : "Upload files or import the fictional sample documents."}
            </p>
          </Empty>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Chunks</th>
                  <th>Indexed</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <button className="file" onClick={() => show(d)}>
                        <FileText />
                        <span>
                          {d.name}
                          <small>
                            {size(d.bytes)} ·{" "}
                            {d.name.split(".").pop()?.toUpperCase()}
                          </small>
                        </span>
                      </button>
                    </td>
                    <td>
                      {d.vectors === d.chunks &&
                      d.embedding === w.prefs.settings.embedding ? (
                        <span className="badge">
                          <CheckCircle2 />
                          Indexed
                        </span>
                      ) : (
                        <span className="badge warn">Reindex needed</span>
                      )}
                    </td>
                    <td>{d.chunks}</td>
                    <td>{date(d.created)}</td>
                    <td>
                      <div className="row">
                        <button
                          className="icon"
                          title="Inspect chunks"
                          onClick={() => show(d)}
                        >
                          <Layers3 />
                        </button>
                        <button
                          className="icon"
                          title="Reindex"
                          disabled={w.busy}
                          onClick={() =>
                            w
                              .job(w.path + "/documents/" + d.id + "/reindex")
                              .catch(w.error)
                          }
                        >
                          <RefreshCw />
                        </button>
                        <button
                          className="icon danger"
                          title="Delete document"
                          disabled={w.busy}
                          onClick={() => remove(d)}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="row between wrap foot">
          <button
            className="link"
            disabled={w.busy}
            onClick={() => w.job(w.path + "/samples").catch(w.error)}
          >
            Import sample library <ArrowRight />
          </button>
          <button
            className="link danger"
            disabled={w.busy}
            onClick={() => remove()}
          >
            <Trash2 />
            Delete knowledge base
          </button>
        </div>
      </section>
      {preview && <Preview doc={preview} w={w} close={() => show(undefined)} />}
      {web && (
        <Modal title="Import a public page" close={() => setWeb(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setWeb(false);
              w.job(w.path + "/website", { url }).catch(w.error);
            }}
          >
            <label>
              Direct public URL
              <input
                required
                type="url"
                autoFocus
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.org/guide"
              />
            </label>
            <p>
              Use the final URL. Redirects, private hosts and scripts are
              excluded.
            </p>
            <button className="primary">Import page</button>
          </form>
        </Modal>
      )}
    </>
  );
}
function Preview({
  doc,
  w,
  close,
}: {
  doc: Doc;
  w: Workspace;
  close: () => void;
}) {
  const chunks = useLoad(
    () => api<Passage[]>(w.path + "/documents/" + doc.id + "/chunks"),
    [doc.id],
    w.error,
  );
  return (
    <Modal title={doc.name} close={close}>
      <p>
        {doc.chunks} chunks · {size(doc.bytes)} · {doc.embedding}
      </p>
      <small className="hash">SHA-256 · {doc.hash}</small>
      {doc.origin && <p>{doc.origin}</p>}
      {chunks?.map((c) => (
        <section key={c.id} className="chunk">
          <b>
            Chunk {c.part + 1} · Page {c.page} · {c.body.length} characters
          </b>
          <small>{c.id}</small>
          <pre>{c.body}</pre>
        </section>
      ))}
    </Modal>
  );
}
