"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { Upload } from "lucide-react";
import { MAX_REPORT_BYTES } from "@/lib/audit/constants";
import { parseReportText } from "@/lib/audit/migrate";
import { reportHref } from "@/lib/reports-repo";
import { saveLocal } from "@/lib/storage/local";
import { Button, Notice, Field } from "./ui";

export function ImportPanel() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<{ message: string; issues?: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState("");
  const [dragging, setDragging] = useState(false);

  async function importText(text: string, fileName: string | null) {
    setError(null);
    const parsed = parseReportText(text);
    if (!parsed.ok) {
      setError({ message: parsed.error, issues: parsed.issues });
      return;
    }
    setBusy(true);
    try {
      await saveLocal(parsed.report, "import", fileName);
      router.push(reportHref(parsed.report.reportId, "local"));
    } catch (e) {
      setError({ message: `Could not store the report in this browser: ${e instanceof Error ? e.message : e}` });
    } finally {
      setBusy(false);
    }
  }

  async function importFile(file: File) {
    if (file.size > MAX_REPORT_BYTES) {
      setError({
        message: `File is ${(file.size / 1024 / 1024).toFixed(2)} MB; the limit is ${MAX_REPORT_BYTES / 1024 / 1024} MB.`,
      });
      return;
    }
    await importText(await file.text(), file.name.slice(0, 200));
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void importFile(f);
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-4 py-8 text-center ${dragging ? "border-accent bg-accent-soft/30" : "border-line-strong"}`}
      >
        <Upload aria-hidden="true" className="text-muted" />
        <p className="text-sm">
          Drop an RTLCheck PK report (<code className="font-mono">.json</code>, max 2 MB) here, or
        </p>
        <label className="inline-flex max-w-full">
          <span className="sr-only">Choose report file</span>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="block w-full max-w-full text-sm file:mr-3 file:rounded-md file:border file:border-line-strong file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-subtle"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      <details className="rounded-md border border-line px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">Paste JSON instead (from “Copy JSON” in the extension)</summary>
        <div className="mt-3 space-y-2">
          <label htmlFor="paste-json" className="block text-sm text-muted">
            Report JSON
          </label>
          <textarea
            id="paste-json"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={6}
            spellCheck={false}
            className="w-full rounded-md border border-line-strong bg-bg p-2 font-mono text-xs"
          />
          <Button variant="primary" disabled={busy || !paste.trim()} onClick={() => importText(paste, null)}>
            Import pasted report
          </Button>
        </div>
      </details>

      <div aria-live="polite">
        {error && (
          <Notice tone="error">
            <p className="font-medium">Import rejected: {error.message}</p>
            {error.issues && (
              <ul className="mt-1 list-disc pl-5 font-mono text-xs">
                {error.issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            )}
          </Notice>
        )}
      </div>
      <p className="text-xs text-muted">
        Imported reports are validated against schema v1 and stored only in this browser (IndexedDB) until you choose to save one
        to Firebase. Importing does not scan anything.
      </p>
    </div>
  );
}

export const FIXTURES = [
  ["en-accessible", "Accessible English page (positive)"],
  ["ur-accessible", "Accessible Urdu RTL page (positive)"],
  ["missing-lang", "Missing lang, alt, labels, names (negative)"],
  ["wrong-direction", "Urdu without RTL, lang=ar mislabel (negative)"],
  ["mixed-script", "Mixed Urdu/English without isolation (negative)"],
  ["physical-css", "RTL page with physical left/right CSS (negative)"],
] as const;

export function FixtureLoader() {
  const router = useRouter();
  const [name, setName] = useState<string>(FIXTURES[2][0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/test-fixtures/${name}.json`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = parseReportText(await res.text());
      if (!parsed.ok) throw new Error(parsed.error);
      if (parsed.report.scan.method !== "fixture-harness")
        throw new Error("Fixture file is not labelled as a fixture-harness report.");
      await saveLocal(parsed.report, "fixture", `${name}.json`);
      router.push(reportHref(parsed.report.reportId, "local"));
    } catch (e) {
      setError(`Could not load fixture report: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        These reports are <strong>test data</strong>: produced by running the real scanner in Chromium against the local fixture
        pages in <code className="font-mono">fixtures/pages/</code>. They are labelled TEST FIXTURE everywhere.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Fixture">
          {(id) => (
            <select
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-line-strong bg-surface px-2 py-2 text-sm"
            >
              {FIXTURES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Button onClick={load} disabled={busy}>
          Load test fixture report
        </Button>
      </div>
      <div aria-live="polite">{error && <Notice tone="error">{error}</Notice>}</div>
    </div>
  );
}
