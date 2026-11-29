"use client";

import Link from "next/link";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { fallbackExplanation } from "@/lib/ai/fallback";
import { buildExplainRequest } from "@/lib/ai/request";
import { byokHeaders, errorMessage } from "@/lib/ai/client";
import { useGeminiKey } from "@/lib/ai/key-store";
import { explainResponseSchema, type AiLanguage, type ExplainResponse } from "@/lib/ai/schema";
import type { Finding, Report } from "@/lib/audit/schema";
import { updateSettings, useSettings } from "@/lib/settings";
import { Button, Notice, Panel, Field } from "./ui";

export function AiPanel({ report, finding }: { report: Report; finding: Finding }) {
  const settings = useSettings();
  const apiKey = useGeminiKey();
  const [language, setLanguage] = useState<AiLanguage>(settings.aiLanguage);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExplainResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fallback = fallbackExplanation(finding);
  const payload = buildExplainRequest(report, finding, language);
  const consented = !!settings.aiConsentAt;

  async function explain() {
    if (!apiKey) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: await byokHeaders(apiKey),
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setError(errorMessage(body, res.status));
        return;
      }
      const parsed = explainResponseSchema.safeParse(body);
      if (!parsed.success) {
        setError("The AI response failed validation in the browser and was discarded.");
        return;
      }
      setResult(parsed.data);
    } catch (e) {
      setError(`Network error: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Explanation" id="explain" className="no-print">
      <div className="space-y-4">
        <div className="space-y-2 text-sm">
          <h3 className="text-xs font-medium tracking-wide text-muted uppercase">Built-in explanation (no AI)</h3>
          <p>{fallback.summary}</p>
          <p className="text-muted">{fallback.whyItMatters}</p>
          <p>
            <span className="font-medium">Fix:</span> {fallback.remediation}
          </p>
          {fallback.limitations && <p className="text-muted">Limitations: {fallback.limitations}</p>}
        </div>

        <div className="border-t border-line pt-4">
          <h3 className="mb-2 flex items-center gap-1 text-xs font-medium tracking-wide text-muted uppercase">
            <Sparkles size={14} aria-hidden="true" /> Gemini explanation (optional)
          </h3>

          {!apiKey ? (
            <Notice>
              Add your own Gemini API key in Settings to enable AI explanations.{" "}
              <Link href="/settings#gemini" className="underline">
                Open Settings
              </Link>
            </Notice>
          ) : !consented ? (
            <div className="space-y-3 text-sm">
              <Notice tone="warn">
                <p>
                  This sends the finding below (rule, status, description, up to 5 selectors and evidence snippets, page lang/dir)
                  to Google&apos;s Gemini API using your own key and quota.{" "}
                  <strong>No URL, title, cookies, form values or full page content are sent.</strong>
                </p>
                <p className="mt-1">
                  On the free tier, Google states it uses submitted content and responses to improve its products and that human
                  reviewers may read them. Do not use it for confidential pages.
                </p>
              </Notice>
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>I understand and allow sending finding data to Gemini. (Revocable in Settings.)</span>
              </label>
              <Button
                variant="primary"
                disabled={!agree}
                onClick={() => updateSettings({ aiConsentAt: new Date().toISOString() })}
              >
                Save consent
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Language">
                  {(id) => (
                    <select
                      id={id}
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as AiLanguage)}
                      className="rounded-md border border-line-strong bg-surface px-2 py-1.5 text-sm"
                    >
                      <option value="en">English</option>
                      <option value="ur">Urdu (اردو)</option>
                      <option value="both">English + Urdu</option>
                    </select>
                  )}
                </Field>
                <Button variant="primary" onClick={explain} disabled={busy}>
                  {busy ? "Asking Gemini…" : "Explain with Gemini"}
                </Button>
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer text-muted">Exactly what will be sent</summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-subtle p-2 font-mono text-xs whitespace-pre-wrap">
                  {JSON.stringify(payload, null, 2)}
                </pre>
              </details>
              <p className="text-xs text-muted">
                Consent given {new Date(settings.aiConsentAt!).toLocaleString()}.{" "}
                <Link href="/settings" className="underline">
                  Manage
                </Link>
              </p>
            </div>
          )}

          <div aria-live="polite" className="mt-3 space-y-3">
            {error && <Notice tone="error">{error} The built-in explanation above still applies.</Notice>}
            {result && <AiResult r={result} status={finding.status} />}
          </div>
        </div>
      </div>
    </Panel>
  );
}

function AiResult({ r, status }: { r: ExplainResponse; status: Finding["status"] }) {
  const e = r.explanation;
  return (
    <div className="space-y-3 rounded-md border border-line p-3 text-sm">
      <p className="text-xs text-muted">
        AI-generated by {r.model}. May be inaccurate. It explains the scanner&apos;s result; the status (“{status}”) comes from
        the deterministic scanner, not from the AI.
      </p>
      <p>{e.summary}</p>
      {e.summaryUrdu && (
        <p lang="ur" dir="rtl" className="rounded-md bg-subtle p-2">
          {e.summaryUrdu}
        </p>
      )}
      <div>
        <h4 className="font-medium">Why it matters</h4>
        <p dir="auto">{e.whyItMatters}</p>
      </div>
      <div>
        <h4 className="font-medium">Steps</h4>
        <ol className="list-decimal space-y-1 pl-5" dir="auto">
          {e.remediationSteps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
      {e.codeExample && (
        <div className="space-y-2">
          <h4 className="font-medium">Example ({e.codeExample.language}, shown as text, never executed)</h4>
          {e.codeExample.before && (
            <>
              <div className="text-xs text-muted">Before</div>
              <pre dir="ltr" className="overflow-x-auto rounded-md bg-subtle p-2 font-mono text-xs">
                {e.codeExample.before}
              </pre>
            </>
          )}
          <div className="text-xs text-muted">After</div>
          <pre dir="ltr" className="overflow-x-auto rounded-md bg-subtle p-2 font-mono text-xs">
            {e.codeExample.after}
          </pre>
        </div>
      )}
      {e.manualChecks.length > 0 && (
        <div>
          <h4 className="font-medium">Still check manually</h4>
          <ul className="list-disc space-y-1 pl-5" dir="auto">
            {e.manualChecks.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
