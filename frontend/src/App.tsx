import { useState, useEffect, type FormEvent } from "react";
import {
  LayoutDashboard,
  PanelLeft,
  MessagesSquare,
  LibraryBig,
  ScanSearch,
  Workflow,
  ChartNoAxesCombined,
  Settings2,
  ChevronDown,
  Plus,
  Sun,
  Moon,
  Menu,
  X,
  Check,
  ArrowUpRight,
  Server,
  CircleAlert,
} from "lucide-react";
import {
  api,
  session,
  type Page,
  type Dashboard,
  type Health,
  type Preferences,
  type Progress,
  type Workspace,
} from "./api";
import { Modal, Empty } from "./shared";
import { Overview, Library } from "./Library";
import { lazy, Suspense } from "react";
const Chat = lazy(() => import("./Chat"));
import { Playground, WorkflowPage, Evaluations, Settings } from "./Insights";
const nav = [
  ["Overview", LayoutDashboard],
  ["AI chat", MessagesSquare],
  ["Knowledge bases", LibraryBig],
  ["Retrieval", ScanSearch],
  ["Agent workflow", Workflow],
  ["Evaluations", ChartNoAxesCombined],
  ["Settings", Settings2],
] as const;
export default function App() {
  const [page, setPage] = useState<Page>("Overview"),
    [dash, setDash] = useState<Dashboard>(),
    [prefs, setPrefs] = useState<Preferences>(),
    [health, setHealth] = useState<Health>(),
    [selected, select] = useState(localStorage.getItem("kb") || "");
  const [dark, setDark] = useState(localStorage.getItem("theme") === "dark"),
    [collapsed, collapse] = useState(false),
    [mobile, setMobile] = useState(false),
    [creating, showCreate] = useState(false),
    [name, setName] = useState(""),
    [version, update] = useState(0);
  const [notice, notify] = useState<{ msg: string; bad: boolean }>(),
    [progress, setProgress] = useState<Progress>(),
    [failed, setFailed] = useState(false);
  const base = dash?.bases.find((b) => b.id === selected) || dash?.bases[0];
  const path = "/bases/" + base?.id;
  function go(p: Page) {
    setPage(p);
    setMobile(false);
  }
  function choose(id: string) {
    select(id);
    localStorage.setItem("kb", id);
  }
  function toast(msg: string) {
    notify({ msg, bad: false });
  }
  function error(e: unknown) {
    notify({ msg: e instanceof Error ? e.message : String(e), bad: true });
  }
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(undefined), 6500);
      return () => clearTimeout(id);
    }
  }, [notice]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  async function refresh() {
    const [d, p, h] = await Promise.all([
      api<Dashboard>("/dashboard"),
      api<Preferences>("/settings"),
      api<Health>("/health"),
    ]);
    setDash(d);
    setPrefs(p);
    setHealth(h);
    update((v) => v + 1);
  }
  async function init() {
    try {
      setFailed(false);
      await session();
      await refresh();
    } catch (e) {
      setFailed(true);
      error(e);
    }
  }
  useEffect(() => {
    void init();
    const id = setInterval(
      () =>
        api<Health>("/health")
          .then(setHealth)
          .catch(() =>
            setHealth((h) => h && { ...h, online: false, status: "offline" }),
          ),
      30000,
    );
    return () => clearInterval(id);
  }, []);
  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      const b = await api<{ id: string }>("/bases", "POST", { name });
      choose(b.id);
      setName("");
      showCreate(false);
      await refresh();
      go("Knowledge bases");
      toast("Knowledge base created");
    } catch (e) {
      error(e);
    }
  }
  async function job(route: string, body?: unknown) {
    setProgress({ state: "queued", stage: "Preparing", percent: 0 });
    try {
      const { id } = await api<{ id: string }>(route, "POST", body);
      const root = route.split("/").slice(0, 3).join("/");
      for (;;) {
        await new Promise((r) => setTimeout(r, 850));
        const j = await api<Progress>(root + "/jobs/" + id);
        setProgress(j);
        if (j.state === "error") throw Error(j.stage);
        if (j.state === "done") {
          const rows = Array.isArray(j.result) ? j.result : [];
          const errors = rows.filter((x) => x.error || x.warning);
          const skipped = rows.filter((x) => x.duplicate).length;
          await refresh();
          if (errors.length)
            error(
              errors
                .map((x) => x.name + " · " + (x.error || x.warning))
                .join(" / ")
                .slice(0, 340),
            );
          else
            toast(
              rows.length
                ? rows.length -
                    skipped +
                    " indexed" +
                    (skipped ? " · " + skipped + " duplicates skipped" : "")
                : "Evaluation complete",
            );
          return;
        }
      }
    } catch (e) {
      error(e);
      throw e;
    } finally {
      setProgress(undefined);
    }
  }
  async function demo() {
    try {
      let b = dash?.bases.find((b) => b.name === "Northstar Works");
      if (!b) b = await api("/bases", "POST", { name: "Northstar Works" });
      choose(b!.id);
      await refresh();
      go("Knowledge bases");
      await job("/bases/" + b!.id + "/samples");
    } catch (e) {
      error(e);
    }
  }
  const workspace: Workspace | undefined =
    prefs && health
      ? {
          base,
          path,
          go,
          refresh,
          prefs,
          health,
          toast,
          error,
          job,
          busy: !!progress,
          version,
          create: () => showCreate(true),
        }
      : undefined;
  return (
    <div
      className={
        "shell " + (collapsed ? "collapsed " : "") + (mobile ? "mobile" : "")
      }
    >
      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}
      <aside>
        <div className="brand">
          <img alt="" src="/mark.svg" />
          <span>
            Knowledge<span>AI</span>
          </span>
          <button
            className="icon mobileonly"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X />
          </button>
        </div>
        <div className="nav">
          {nav.map(([title, Icon], i) => (
            <div key={title}>
              {[0, 3, 6].includes(i) && (
                <div className="sectionlabel">
                  {i === 0
                    ? "Workspace"
                    : i === 3
                      ? "Developer tools"
                      : "Preferences"}
                </div>
              )}
              <button
                title={title}
                className={page === title ? "active" : ""}
                onClick={() => go(title)}
              >
                <Icon />
                <span>{title}</span>
              </button>
            </div>
          ))}
        </div>
        <div className="sidebottom">
          <div className="local">
            <span className="row">
              <Server />
              <span>Local inference</span>
            </span>
            <div>
              <i className={health?.online ? "dot" : "dot off"} />
              {health?.online ? "Ollama connected" : "Ollama unavailable"}
            </div>
          </div>
          <a
            className="docs"
            href="http://127.0.0.1:8000/docs"
            rel="noreferrer"
            target="_blank"
          >
            API documentation <ArrowUpRight />
          </a>
        </div>
      </aside>
      <div className="main">
        <header>
          <div className="row">
            <button
              className="icon desktop"
              aria-label="Toggle sidebar"
              onClick={() => collapse(!collapsed)}
            >
              <PanelLeft />
            </button>
            <button
              className="icon mobileonly"
              aria-label="Menu"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <span className="divider" />
            <div className="picker">
              <LibraryBig />
              <span>{base?.name || "Select a knowledge base"}</span>
              <ChevronDown />
              <select
                aria-label="Knowledge base"
                disabled={!!progress}
                value={base?.id || ""}
                onChange={(e) =>
                  e.target.value === "new"
                    ? showCreate(true)
                    : choose(e.target.value)
                }
              >
                {!base && <option value="">No knowledge base</option>}
                {dash?.bases.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
                <option value="new">+ Create knowledge base</option>
              </select>
            </div>
            <button
              className="icon desktop"
              title="Create knowledge base"
              aria-label="Create knowledge base"
              onClick={() => showCreate(true)}
            >
              <Plus />
            </button>
          </div>
          <div className="row">
            <span className="online desktop">
              <i className={health?.online ? "dot" : "dot off"} />
              {health?.online ? "System online" : "Limited mode"}
            </span>
            <span className="divider desktop" />
            <button
              className="icon"
              aria-label="Switch theme"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <span className="avatar" title="Local workspace">
              L
            </span>
          </div>
        </header>
        <main key={base?.id || "blank"}>
          {workspace && dash ? (
            <>
              {page === "Overview" ? (
                <Overview
                  w={workspace}
                  dash={dash}
                  demo={demo}
                  choose={choose}
                />
              ) : page === "Settings" ? (
                <Settings w={workspace} dark={dark} setDark={setDark} />
              ) : !base ? (
                <Empty title="Choose a knowledge base">
                  <p>
                    Start with your own files or explore the fictional Northstar
                    Works library.
                  </p>
                  <div className="row wrap">
                    <button onClick={() => showCreate(true)}>
                      Create knowledge base
                    </button>
                    <button
                      className="primary"
                      disabled={!!progress}
                      onClick={demo}
                    >
                      Load sample library
                    </button>
                  </div>
                </Empty>
              ) : page === "Knowledge bases" ? (
                <Library w={workspace} bases={dash.bases} choose={choose} />
              ) : page === "AI chat" ? (
                <Suspense fallback={<div className="skeleton" />}>
                  <Chat w={workspace} />
                </Suspense>
              ) : page === "Retrieval" ? (
                <Playground w={workspace} />
              ) : page === "Agent workflow" ? (
                <WorkflowPage w={workspace} />
              ) : (
                <Evaluations w={workspace} />
              )}
            </>
          ) : failed ? (
            <Empty title="Workspace unavailable">
              <button onClick={init}>Reconnect</button>
            </Empty>
          ) : (
            <div className="skeleton" />
          )}
        </main>
      </div>
      {creating && (
        <Modal title="New knowledge base" close={() => showCreate(false)}>
          <form onSubmit={create}>
            <label>
              Name
              <input
                required
                autoFocus
                maxLength={80}
                placeholder="e.g. Operations handbook"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button className="primary" disabled={!name.trim()}>
              Create knowledge base
            </button>
          </form>
        </Modal>
      )}
      {progress && (
        <div className="progress">
          <strong>{progress.stage}</strong>
          <progress max="100" value={progress.percent} />
        </div>
      )}
      {notice && (
        <div role="status" className={"toast " + (notice.bad ? "bad" : "")}>
          {notice.bad ? <CircleAlert /> : <Check />}
          <span>{notice.msg}</span>
          <button
            className="icon"
            aria-label="Dismiss"
            onClick={() => notify(undefined)}
          >
            <X />
          </button>
        </div>
      )}
    </div>
  );
}
