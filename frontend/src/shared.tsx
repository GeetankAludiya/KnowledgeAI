import { useEffect, useState, type ReactNode } from "react";
import { X, Inbox, ArrowUpRight, Clock3, CheckCircle2 } from "lucide-react";
import { keys, modes, ms, type Mode, type Passage, type Step } from "./api";
export function ModeSelect({
  value,
  onChange,
}: {
  value: Mode;
  onChange: (v: Mode) => void;
}) {
  return (
    <select
      aria-label="Retrieval mode"
      value={value}
      onChange={(e) => onChange(e.target.value as Mode)}
    >
      {keys.map((k) => (
        <option key={k} value={k}>
          {modes[k]}
        </option>
      ))}
    </select>
  );
}
export function Empty({
  title,
  children,
  icon,
}: {
  title: string;
  children?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="emptyicon">{icon || <Inbox />}</span>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [close]);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal"
      >
        <div className="row between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function TraceList({ steps }: { steps: Step[] }) {
  return (
    <div className="steps">
      {steps.map((s, i) => (
        <div key={i} className="row">
          <CheckCircle2 />
          <strong>{s.node}</strong>
          <span className="grow">{s.detail}</span>
          <small>
            <Clock3 />
            {ms(s.ms)}
          </small>
        </div>
      ))}
    </div>
  );
}
export function Evidence({ hit }: { hit: Passage }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="citation" onClick={() => setOpen(true)}>
        <b>{hit.number}</b>
        <span>
          {hit.name}
          <small>Page {hit.page} · Source excerpt</small>
        </span>
        <ArrowUpRight />
      </button>
      {open && (
        <Modal title={hit.name} close={() => setOpen(false)}>
          <p className="muted">
            Page {hit.page} · {hit.id}
          </p>
          <pre>{hit.body}</pre>
          {hit.origin && <p className="muted">{hit.origin}</p>}
        </Modal>
      )}
    </>
  );
}
export function Download({ report }: { report: unknown }) {
  return (
    <button
      onClick={() => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(report, null, 2)], {
            type: "application/json",
          }),
        );
        a.download = "knowledgeai-evaluation.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }}
    >
      Export JSON
    </button>
  );
}
export function useLoad<T>(
  fn: () => Promise<T>,
  deps: unknown[],
  error: (e: unknown) => void,
) {
  const [value, set] = useState<T>();
  useEffect(() => {
    let valid = true;
    fn()
      .then((data) => {
        if (valid) set(data);
      })
      .catch(error);
    return () => {
      valid = false;
    };
  }, deps);
  return value;
}
