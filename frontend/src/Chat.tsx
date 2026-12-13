import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import highlight from "rehype-highlight";
import {
  Plus,
  MessageSquare,
  Trash2,
  Copy,
  RotateCw,
  Paperclip,
  ArrowUp,
  Square,
  BookOpen,
  ArrowUpRight,
  History,
  ChevronDown,
  Workflow,
  FileSearch,
  Calculator,
  Globe,
} from "lucide-react";
import {
  api,
  stream,
  ms,
  date,
  type Workspace,
  type Turn,
  type Thread,
  type Answer,
  type Doc,
  type Step,
} from "./api";
import { ModeSelect, TraceList, Evidence, useLoad } from "./shared";
export function Reply({
  answer,
  copy,
  again,
}: {
  answer: Answer;
  copy: () => void;
  again: () => void;
}) {
  return (
    <div className="reply">
      <div className="row">
        <img src="/mark.svg" alt="" />
        <strong>KnowledgeAI</strong>
        <small>
          {answer.fallback ? "Source excerpts" : answer.model || answer.intent}{" "}
          · {ms(answer.ms)}
        </small>
      </div>
      <div className="prose">
        <Markdown
          remarkPlugins={[gfm]}
          rehypePlugins={[highlight]}
          components={{
            img: () => null,
            a: ({ children }) => <span>{children}</span>,
          }}
        >
          {answer.answer}
        </Markdown>
      </div>
      {answer.warning && <div className="warntext">{answer.warning}</div>}
      {answer.citations.length > 0 && (
        <>
          <p className="sourcetitle">
            <BookOpen /> Sources
          </p>
          <div className="sources">
            {answer.citations.map((hit) => (
              <Evidence hit={hit} key={hit.id} />
            ))}
          </div>
        </>
      )}
      <div className="row actions">
        <button className="icon" title="Copy response" onClick={copy}>
          <Copy />
        </button>
        <button className="icon" title="Regenerate" onClick={again}>
          <RotateCw />
        </button>
        <details>
          <summary>
            <Workflow />
            {answer.trace.length} steps · {answer.tokens} tokens <ChevronDown />
          </summary>
          <TraceList steps={answer.trace} />
        </details>
      </div>
    </div>
  );
}
export default function Chat({ w }: { w: Workspace }) {
  const [thread, select] = useState(""),
    [turns, setTurns] = useState<Turn[]>([]),
    [input, setInput] = useState(""),
    [pending, setPending] = useState(""),
    [draft, setDraft] = useState(""),
    [steps, setSteps] = useState<Step[]>([]),
    [stage, setStage] = useState(""),
    [drawer, show] = useState(false);
  const [mode, setMode] = useState(w.prefs.settings.mode),
    [model, setModel] = useState(w.prefs.settings.model),
    [doc, choose] = useState("");
  const list = useLoad(
    () => api<Thread[]>(w.path + "/threads"),
    [w.path, w.version],
    w.error,
  );
  const docs = useLoad(
    () => api<Doc[]>(w.path + "/documents"),
    [w.path, w.version],
    w.error,
  );
  const controller = useRef<AbortController | null>(null),
    bottom = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [turns, draft, pending]);
  async function load(id: string) {
    if (pending) return;
    try {
      setTurns(id ? await api<Turn[]>(w.path + "/threads/" + id) : []);
      select(id);
      show(false);
      setInput("");
    } catch (e) {
      w.error(e);
    }
  }
  async function remove(id: string) {
    if (!confirm("Delete this conversation and its checkpoints?")) return;
    try {
      await api(w.path + "/threads/" + id, "DELETE");
      if (id === thread) await load("");
      await w.refresh();
    } catch (e) {
      w.error(e);
    }
  }
  async function send(q: string) {
    q = q.trim();
    if (!q || pending || w.busy) return;
    const cancel = new AbortController();
    controller.current = cancel;
    setPending(q);
    setInput("");
    setDraft("");
    setSteps([]);
    setStage("Starting");
    try {
      for await (const e of stream(
        w.path + "/chat/stream",
        {
          question: q,
          thread: thread || null,
          mode,
          model,
          document: doc || null,
        },
        cancel.signal,
      )) {
        if (e.type === "thread") select(e.thread);
        if (e.type === "token") setDraft((d) => d + e.text);
        if (e.type === "step") setSteps((s) => [...s, e]);
        if (e.type === "stage") setStage(e.node);
        if (e.type === "recovery") setStage(e.detail);
        if (e.type === "error") throw Error(e.detail);
        if (e.type === "final")
          setTurns((s) => [...s, { question: q, result: e }]);
      }
    } catch (e) {
      if (!cancel.signal.aborted) {
        w.error(e);
        setInput(q);
      } else w.toast("Generation stopped");
    } finally {
      setPending("");
      controller.current = null;
      await w.refresh().catch(w.error);
    }
  }
  const suggestions = [
    ["Summarize the main policies in these documents", BookOpen],
    ["Compare the support and refund timelines", FileSearch],
    ["Calculate 84 * 0.58", Calculator],
    ["web: https://example.org/ Summarize this page", Globe],
  ] as const;
  return (
    <div className="chatpage">
      <div className="heading">
        <div>
          <h1>AI chat</h1>
          <p>Ask questions across {w.base?.name}.</p>
        </div>
        <div className="row">
          <button
            className="historytoggle"
            aria-label="Conversation history"
            onClick={() => show(!drawer)}
          >
            <History />
          </button>
          <button
            className="primary"
            disabled={!!pending}
            onClick={() => load("")}
          >
            <Plus />
            New chat
          </button>
        </div>
      </div>
      <section className="card chatgrid">
        <div className={"history " + (drawer ? "open" : "")}>
          <div className="eyebrow">CONVERSATIONS</div>
          {!list?.length && <p>Your chats will appear here.</p>}
          {list?.map((t) => (
            <div
              className={"thread " + (thread === t.id ? "current" : "")}
              key={t.id}
            >
              <button disabled={!!pending} onClick={() => load(t.id)}>
                <MessageSquare />
                <span>
                  {t.title}
                  <small>{date(t.created)}</small>
                </span>
              </button>
              <button
                title="Delete conversation"
                className="icon danger"
                disabled={!!pending}
                onClick={() => remove(t.id)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
        <div className="chatbody">
          <div className="toolbar row wrap">
            <select
              aria-label="Chat model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              {[
                ...new Set([
                  model,
                  ...w.health.models.filter((x) => !x.includes("embed")),
                ]),
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <ModeSelect value={mode} onChange={setMode} />
            <select
              aria-label="Limit to document"
              value={doc}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All documents</option>
              {docs?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="messages">
            {!turns.length && !pending && (
              <div className="welcome">
                <img src="/mark.svg" alt="" />
                <h2>What would you like to know?</h2>
                <p>
                  {docs?.length
                    ? "Ask about a source or try a suggested question."
                    : "Attach a document below to start asking questions."}
                </p>
                <div className="prompts">
                  {suggestions.map(([q, Icon]) => (
                    <button key={q} onClick={() => setInput(q)}>
                      <Icon />
                      <span>{q}</span>
                      <ArrowUpRight />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map(({ question, result }, i) => (
              <div key={i}>
                <div className="question">{question}</div>
                <Reply
                  answer={result}
                  copy={() =>
                    navigator.clipboard
                      .writeText(result.answer)
                      .then(() => w.toast("Response copied"))
                      .catch(w.error)
                  }
                  again={() => send(question)}
                />
              </div>
            ))}
            {pending && (
              <>
                <div className="question">{pending}</div>
                <div className="reply">
                  <div className="row">
                    <img src="/mark.svg" alt="" />
                    <strong className="pulse">{stage}</strong>
                    <small>{steps.length} steps · Checking evidence</small>
                  </div>
                  <p className="draft">{draft}</p>
                  <details>
                    <summary>Execution details</summary>
                    <TraceList steps={steps} />
                  </details>
                </div>
              </>
            )}
            <div ref={bottom} />
          </div>
          <div className="composer">
            <textarea
              rows={2}
              maxLength={1500}
              aria-label="Message"
              placeholder="Ask about your documents…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  void send(input);
                }
              }}
            />
            <div className="row between">
              <div className="row">
                <button
                  className="icon"
                  disabled={w.busy || !!pending}
                  title="Attach to this knowledge base"
                  onClick={() => file.current?.click()}
                >
                  <Paperclip />
                </button>
                <small>Enter to send · Shift + Enter for a new line</small>
              </div>
              <input
                ref={file}
                hidden
                type="file"
                multiple
                onChange={(e) => {
                  const f = new FormData();
                  for (const item of e.target.files || [])
                    f.append("files", item);
                  if (e.target.files?.length)
                    w.job(w.path + "/documents", f)
                      .then(() => choose(""))
                      .catch(w.error);
                  e.target.value = "";
                }}
              />
              {pending ? (
                <button
                  className="primary icon"
                  aria-label="Stop generation"
                  onClick={() => controller.current?.abort()}
                >
                  <Square />
                </button>
              ) : (
                <button
                  className="primary icon"
                  aria-label="Send message"
                  disabled={!input.trim() || w.busy}
                  onClick={() => send(input)}
                >
                  <ArrowUp />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
