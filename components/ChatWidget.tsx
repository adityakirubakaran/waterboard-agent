"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { DISCLAIMER } from "@/lib/constants";
import { linkSegments } from "@/lib/systems";
import { ASK_EVENT } from "./ask";

interface Source {
  title: string;
  url: string;
  page?: number;
  sourceId?: string;
}
interface Msg {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  status?: string;
  followUps?: string[];
  options?: string[];
  streaming?: boolean;
  error?: boolean;
  /** For an error: the question to send again. */
  retry?: string;
}

type Stage = "searching" | "writing" | null;

const STARTERS = [
  "How much is the grade 2 drinking water operator exam?",
  "When is my annual water use report due?",
  "Do I need a storm water permit for my business?",
  "Who do I tell if I see someone dumping into a creek?",
];

const DROPPED = "The connection dropped before the answer arrived. Please try again.";

/** A random id per browser tab, so the log can group one visitor's questions without knowing who they are. */
function sessionId(): string {
  const make = () =>
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  try {
    const existing = sessionStorage.getItem("wb-session");
    if (existing) return existing;
    const id = make();
    sessionStorage.setItem("wb-session", id);
    return id;
  } catch {
    return make();
  }
}

function isPdf(url: string) {
  return /\.pdf(#|$)/i.test(url);
}

/** The badge for a source: PDF, Word, Excel or a web page. */
function docBadge(url: string): { label: string; cls: string } {
  if (isPdf(url)) return { label: "PDF", cls: " doc-pdf" };
  if (/\.docx?(#|$)/i.test(url)) return { label: "Word", cls: " doc-word" };
  if (/\.xls[xm]?(#|$)/i.test(url)) return { label: "Excel", cls: " doc-excel" };
  return { label: "Page", cls: "" };
}

function DocLabel({ s }: { s: Source }) {
  const badge = docBadge(s.url);
  return (
    <>
      <span className={`doc-badge${badge.cls}`}>{badge.label}</span>
      <span className="doc-title">
        {s.title}
        {s.page && s.page > 1 ? <span className="doc-page">, page {s.page}</span> : null}
      </span>
    </>
  );
}

/**
 * Where the answer came from. In interviews, reviewers wanted the agent to get people to the right page
 * quickly rather than stand in for it, so an answer leads with the document to open (the first page cited,
 * preferring a real page over a program directory note) and lists the others under it.
 */
function Sources({ sources, status }: { sources: Source[]; status?: string }) {
  const main = status === "answered" ? (sources.find((s) => s.sourceId !== "program-directory") ?? sources[0]) : undefined;
  const rest = sources.filter((s) => s !== main);
  return (
    <div className="msg-sources">
      {main && (
        <a className="source-main" href={main.url} target="_blank" rel="noopener noreferrer">
          <span className="source-main-label">Read it on the official {docBadge(main.url).label === "Page" ? "page" : "document"}</span>
          <span className="source-main-doc">
            <DocLabel s={main} />
          </span>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M4.5 2.5h5v5M9.5 2.5 3 9" />
          </svg>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
      {rest.length > 0 && (
        <>
          <p>{main ? "Also see" : status === "answered" ? "Sources" : "Where to get help"}</p>
          <ul>
            {rest.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  <DocLabel s={s} />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Emails, phone numbers and named systems (CalWATRS, SMARTS, FAAST...) in an answer become links. */
function Linkify({ text }: { text: string }) {
  return (
    <>
      {linkSegments(text).map((seg, i) =>
        !seg.href ? (
          <Fragment key={i}>{seg.text}</Fragment>
        ) : seg.kind === "system" ? (
          <a key={i} className="sys-link" href={seg.href} target="_blank" rel="noopener noreferrer">
            {seg.text}
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M4.5 2.5h5v5M9.5 2.5 3 9" />
            </svg>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <a key={i} href={seg.href}>
            {seg.text}
          </a>
        ),
      )}
    </>
  );
}

/** The answer, with its closing "Next step:" sentence set apart so the visitor sees what to do. */
function AnswerText({ text, streaming }: { text: string; streaming?: boolean }) {
  const at = text.search(/\bNext step:/);
  const main = (at >= 0 ? text.slice(0, at) : text).trim();
  const rest = at >= 0 ? text.slice(at + "Next step:".length).trim() : "";
  const next = rest ? rest[0].toUpperCase() + rest.slice(1) : "";
  return (
    <>
      {main && (
        <div className="msg-text">
          {main.split(/\n{2,}/).map((p, i) => (
            <p key={i}>
              <Linkify text={p} />
            </p>
          ))}
          {streaming && !next && <span className="caret" aria-hidden="true" />}
        </div>
      )}
      {next && (
        <div className="next-step">
          <span className="next-step-label">Next step</span>
          <p>
            <Linkify text={next} />
            {streaming && <span className="caret" aria-hidden="true" />}
          </p>
        </div>
      )}
    </>
  );
}

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage>(null);
  const session = useRef<string>("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const msgsRef = useRef<Msg[]>([]);
  const warmed = useRef(false);
  msgsRef.current = msgs;

  // load the assistant's pages on the server while the visitor is still reading or typing
  const warm = useCallback(() => {
    if (warmed.current) return;
    warmed.current = true;
    fetch("/api/chat", { method: "GET", cache: "no-store" }).catch(() => {
      warmed.current = false;
    });
  }, []);

  useEffect(() => {
    session.current = sessionId();
    const t = setTimeout(warm, 1500);
    return () => clearTimeout(t);
  }, [warm]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, stage]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // grow the text box with its content, up to a few lines
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input]);

  /** Update the assistant message at the end of the list (the one being written). */
  const patchLast = (patch: (m: Msg) => Msg) =>
    setMsgs((all) => {
      const copy = all.slice();
      const i = copy.length - 1;
      if (i >= 0 && copy[i].role === "assistant") copy[i] = patch(copy[i]);
      return copy;
    });

  const send = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || busy) return;
      setOpen(true);
      setInput("");
      const history = [...msgsRef.current.filter((m) => !m.error && !m.streaming), { role: "user" as const, content: q }];
      setMsgs((m) => [...m.filter((x) => !x.error), { role: "user", content: q }, { role: "assistant", content: "", streaming: true }]);
      setBusy(true);
      setStage("searching");

      let gotText = false;
      const attempt = async () => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 75_000);
        try {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ session: session.current, stream: true, messages: history.map((m) => ({ role: m.role, content: m.content })) }),
            signal: ctrl.signal,
          });
          if (!res.ok || !res.body) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error ?? "The assistant didn't respond. Try again in a moment.");
          }
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = "";
          let finished = false;
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let nl: number;
            while ((nl = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, nl).trim();
              buf = buf.slice(nl + 1);
              if (!line) continue;
              const ev = JSON.parse(line);
              if (ev.type === "stage") setStage(ev.stage);
              else if (ev.type === "delta") {
                gotText = true;
                setStage(null);
                patchLast((m) => ({ ...m, content: m.content + ev.text }));
              } else if (ev.type === "final") {
                finished = true;
                patchLast(() => ({
                  role: "assistant",
                  content: ev.answer,
                  sources: ev.sources ?? [],
                  status: ev.status,
                  followUps: ev.followUps ?? [],
                  options: ev.options ?? [],
                }));
              } else if (ev.type === "error") {
                throw new Error(ev.error ?? "Sorry, something went wrong. Please try again.");
              }
            }
          }
          if (!finished) throw new TypeError(DROPPED);
        } finally {
          clearTimeout(timer);
        }
      };

      try {
        try {
          await attempt();
        } catch (e) {
          // a dropped connection before any text arrived: one quiet retry
          if (e instanceof TypeError && !gotText) {
            await new Promise((r) => setTimeout(r, 700));
            await attempt();
          } else throw e;
        }
      } catch (e) {
        const msg = e instanceof TypeError || (e as Error).name === "AbortError" ? DROPPED : String((e as Error).message ?? e);
        patchLast(() => ({ role: "assistant", content: msg, error: true, retry: q }));
      } finally {
        setBusy(false);
        setStage(null);
        inputRef.current?.focus();
      }
    },
    [busy],
  );

  // the header search, the sidebar panel and other buttons open the chat with a question
  useEffect(() => {
    const onAsk = (e: Event) => void send(String((e as CustomEvent).detail ?? ""));
    window.addEventListener(ASK_EVENT, onAsk);
    return () => window.removeEventListener(ASK_EVENT, onAsk);
  }, [send]);

  const lastBot = [...msgs].reverse().find((m) => m.role === "assistant" && !m.streaming && !m.error);

  if (!open) {
    return (
      <button type="button" className="launcher" onClick={() => setOpen(true)} onMouseEnter={warm} onFocus={warm}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5h16v11H10l-5 4v-4H4z" />
        </svg>
        Ask the Water Boards
      </button>
    );
  }

  return (
    <section className="chat" role="dialog" aria-label="Water Boards Assistant">
      <header className="chat-head">
        <div className="chat-title">
          <h2>Water Boards Assistant</h2>
          <p>Answers from Water Board pages, with sources</p>
        </div>
        {msgs.length > 0 && (
          <button type="button" className="chat-restart" onClick={() => !busy && setMsgs([])} disabled={busy}>
            New chat
          </button>
        )}
        <button type="button" className="chat-close" onClick={() => setOpen(false)} aria-label="Close the assistant">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <p className="chat-disclaimer">{DISCLAIMER}</p>

      <div className="chat-body" ref={bodyRef} aria-live="polite">
        {msgs.length === 0 && (
          <div className="chat-intro">
            <p>
              Ask about fees, permits, deadlines or forms. I&apos;ll point you to the Water Board page or document that answers it, and
              tell you the next step and who to contact.
            </p>
            <p className="chat-intro-note">
              I can&apos;t give legal advice or look up your own permit, application or payment. Check the linked page before you act.
            </p>
            <p className="chips-label">Try one of these</p>
            <div className="chips">
              {STARTERS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => void send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="msg msg-user">
              {m.content}
            </div>
          ) : m.streaming && !m.content ? (
            <div key={i} className="msg msg-bot msg-wait" aria-label="The assistant is working">
              <span className="dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              {stage === "writing" ? "Writing the answer" : "Searching Water Board pages"}
            </div>
          ) : (
            <Fragment key={i}>
              <div className={`msg msg-bot${m.error ? " msg-error" : ""}${m.status && m.status !== "answered" ? ` msg-${m.status}` : ""}`}>
                {m.error ? (
                  <>
                    <p className="msg-text">{m.content}</p>
                    {m.retry && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void send(m.retry!)} disabled={busy}>
                        Try again
                      </button>
                    )}
                  </>
                ) : (
                  <AnswerText text={m.content} streaming={m.streaming} />
                )}
                {!m.error && !m.streaming && m.sources && m.sources.length > 0 && <Sources sources={m.sources} status={m.status} />}
              </div>
              {m === lastBot && !busy && (m.options?.length ?? 0) > 0 && (
                <div className="chips chips-options" aria-label="Choose an answer">
                  {m.options!.map((o) => (
                    <button key={o} type="button" className="chip chip-option" onClick={() => void send(o)}>
                      {o}
                    </button>
                  ))}
                </div>
              )}
              {m === lastBot && !busy && (m.followUps?.length ?? 0) > 0 && (
                <div className="follow-ups">
                  <p className="chips-label">Related questions</p>
                  <div className="chips">
                    {m.followUps!.map((f) => (
                      <button key={f} type="button" className="chip" onClick={() => void send(f)}>
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Fragment>
          ),
        )}
      </div>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <label htmlFor="chat-input" className="sr-only">
          Your question
        </label>
        <textarea
          id="chat-input"
          ref={inputRef}
          rows={1}
          value={input}
          maxLength={1000}
          placeholder="Ask a question"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
        />
        <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()} aria-label="Send">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12h15M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
      <p className="chat-notice">We save the questions you type, not your name or email. Please leave out personal details.</p>
    </section>
  );
}
