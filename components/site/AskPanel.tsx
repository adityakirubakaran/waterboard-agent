"use client";

import { useState } from "react";
import { askAssistant } from "../ask";
import { STARTERS } from "@/lib/homepage";

/** A sidebar panel in the site's own panel style that opens the assistant with a question. */
export default function AskPanel() {
  const [q, setQ] = useState("");
  return (
    <div className="panel panel-default ask-panel">
      <div className="panel-heading">
        <h2>Have a question? Ask the assistant</h2>
      </div>
      <div className="panel-body">
        <p>Fees, permits, deadlines and forms, answered from Water Board pages with a link to every source.</p>
        <form
          className="ask-panel-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) askAssistant(q.trim());
            setQ("");
          }}
        >
          <label htmlFor="ask-panel-input" className="sr-only">
            Your question
          </label>
          <input id="ask-panel-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your question" autoComplete="off" />
          <button type="submit" className="btn btn-primary">
            Ask
          </button>
        </form>
        <p className="ask-panel-try">Try:</p>
        <ul className="ask-panel-list">
          {STARTERS.slice(0, 3).map((s) => (
            <li key={s}>
              <button type="button" className="link-button" onClick={() => askAssistant(s)}>
                {s}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
