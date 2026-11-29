"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, ExternalLink } from "lucide-react";
import { byokHeaders, errorMessage } from "@/lib/ai/client";
import { maskKey, removeGeminiKey, setGeminiKey, useGeminiKey } from "@/lib/ai/key-store";
import { testKeyResponseSchema } from "@/lib/ai/schema";
import { Button, Notice, Panel } from "./ui";

type TestState =
  { state: "idle" } | { state: "testing" } | { state: "ok"; model: string; at: string } | { state: "error"; message: string };

export function GeminiKeySettings() {
  const stored = useGeminiKey();
  const [draft, setDraft] = useState("");
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(false);
  const [test, setTest] = useState<TestState>({ state: "idle" });
  const [model, setModel] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/explain", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { model?: string } | null) => setModel(typeof d?.model === "string" ? d.model : null))
      .catch(() => setModel(null));
  }, []);

  function save() {
    const v = draft.trim();
    if (!v) return;
    try {
      setGeminiKey(v);
    } catch {
      setNotice("This browser blocked session storage, so the key cannot be kept.");
      return;
    }
    setDraft("");
    setShow(false);
    setEditing(false);
    setTest({ state: "idle" });
    setNotice("Key saved for this browser session.");
  }

  function remove() {
    removeGeminiKey();
    setDraft("");
    setEditing(false);
    setTest({ state: "idle" });
    setNotice("Key removed from this browser session.");
  }

  async function runTest() {
    if (!stored) return;
    setTest({ state: "testing" });
    setNotice(null);
    try {
      const res = await fetch("/api/gemini/test", {
        method: "POST",
        headers: await byokHeaders(stored),
        body: "{}",
        cache: "no-store",
      });
      const body: unknown = await res.json().catch(() => null);
      const parsed = testKeyResponseSchema.safeParse(body);
      if (res.ok && parsed.success) setTest({ state: "ok", model: parsed.data.model, at: new Date().toLocaleTimeString() });
      else setTest({ state: "error", message: errorMessage(body, res.status) });
    } catch {
      setTest({ state: "error", message: "Could not reach RTLCheck PK's server. Check your connection." });
    }
  }

  const showInput = !stored || editing;
  return (
    <Panel title="Gemini API key (bring your own key)" id="gemini" className="md:col-span-2">
      <div className="space-y-4 text-sm">
        <p>
          AI explanations use <strong>your own</strong> Google Gemini API key. Requests are billed to, and count against, your own
          Gemini quota; RTLCheck PK has no shared key. Everything else (extension, import, reports, export) works without a key.
        </p>
        <p>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 py-1 underline"
          >
            Get a key in Google AI Studio <ExternalLink size={14} aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </p>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">Model</dt>
          <dd className="font-mono text-xs leading-5">{model ?? "unknown"}</dd>
          <dt className="text-muted">Key</dt>
          <dd className="font-mono text-xs leading-5" data-testid="key-status">
            {stored ? `${maskKey(stored)} (this session)` : "not set"}
          </dd>
          <dt className="text-muted">Connection</dt>
          <dd>
            <span role="status" aria-live="polite" data-testid="connection-status">
              {test.state === "idle" && (stored ? "Not tested" : "—")}
              {test.state === "testing" && "Testing…"}
              {test.state === "ok" && (
                <span className="text-ok">
                  Connected: Google accepted the key for {test.model} ({test.at}).
                </span>
              )}
              {test.state === "error" && <span className="text-critical">Failed: {test.message}</span>}
            </span>
          </dd>
        </dl>

        {showInput && (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <label htmlFor="gemini-key">{stored ? "New Gemini API key" : "Gemini API key"}</label>
              <div className="flex min-w-0 gap-1">
                <input
                  id="gemini-key"
                  type={show ? "text" : "password"}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  className="w-full min-w-0 rounded-md border border-line-strong bg-surface px-2 py-1.5 font-mono"
                />
                <Button onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? "Hide key" : "Show key"}>
                  {show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </Button>
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
              disabled={!draft.trim()}
            >
              Save key
            </button>
            {editing && <Button onClick={() => setEditing(false)}>Cancel</Button>}
          </form>
        )}

        {stored && (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={runTest} disabled={test.state === "testing"}>
              Test connection
            </Button>
            {!editing && <Button onClick={() => setEditing(true)}>Replace key</Button>}
            <Button variant="danger" onClick={remove}>
              Remove key
            </Button>
          </div>
        )}

        <div aria-live="polite">{notice && <Notice>{notice}</Notice>}</div>

        <details className="rounded-md border border-line px-3 py-2">
          <summary className="cursor-pointer font-medium">Where the key goes</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
            <li>
              Stored in this tab&apos;s <code className="font-mono">sessionStorage</code> only. It survives reloads and is
              discarded when you close the tab or browser. Not in Firestore, your account, reports, exports, local history or
              URLs.
            </li>
            <li>
              Not encrypted. Any script running on this site could read it, so an XSS bug here would expose it. Use a key you can
              revoke, and remove it when done.
            </li>
            <li>
              Sent over HTTPS in an <code className="font-mono">X-Gemini-Api-Key</code> header only when you click Test connection
              or Explain. RTLCheck PK&apos;s server uses it for that single request to call Google, then discards it. It is not
              stored or logged by the app. Vercel infrastructure handles the request in transit.
            </li>
            <li>
              Google receives the key and the finding details you choose to explain. Free-tier content may be used by Google to
              improve its products and may be reviewed by humans.
            </li>
          </ul>
        </details>
      </div>
    </Panel>
  );
}
