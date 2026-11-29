"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDate, reportHref, type ReportRow } from "@/lib/reports-repo";
import { MethodBadge, StorageBadge } from "./badges";
import { Notice, Field } from "./ui";
import { useReportRows } from "./use-reports";

export function ReportList({ limit, filters = false }: { limit?: number; filters?: boolean }) {
  const { rows, error, cloudError } = useReportRows();
  const [storage, setStorage] = useState<"all" | "local" | "cloud">("all");
  const [method, setMethod] = useState<"all" | "extension" | "fixture-harness">("all");
  const [q, setQ] = useState("");

  const visible = useMemo(() => {
    let r: ReportRow[] = rows ?? [];
    if (storage !== "all") r = r.filter((x) => x.storage === storage);
    if (method !== "all") r = r.filter((x) => x.method === method);
    if (q.trim()) {
      const n = q.trim().toLowerCase();
      r = r.filter((x) => x.title.toLowerCase().includes(n) || x.url.toLowerCase().includes(n));
    }
    return limit ? r.slice(0, limit) : r;
  }, [rows, storage, method, q, limit]);

  if (error) return <Notice tone="error">Could not read stored reports: {error}</Notice>;
  if (!rows) return <p className="text-sm text-muted">Loading reports…</p>;

  return (
    <div className="space-y-3">
      {cloudError && <Notice tone="error">Firebase reports could not be loaded: {cloudError}</Notice>}
      {filters && (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Search">
            {(id) => (
              <input
                id={id}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="title or URL"
                className="rounded-md border border-line-strong bg-surface px-2 py-1.5"
              />
            )}
          </Field>
          <Field label="Stored in">
            {(id) => (
              <select
                id={id}
                value={storage}
                onChange={(e) => setStorage(e.target.value as typeof storage)}
                className="rounded-md border border-line-strong bg-surface px-2 py-1.5"
              >
                <option value="all">Anywhere</option>
                <option value="local">This browser</option>
                <option value="cloud">Firebase</option>
              </select>
            )}
          </Field>
          <Field label="Origin">
            {(id) => (
              <select
                id={id}
                value={method}
                onChange={(e) => setMethod(e.target.value as typeof method)}
                className="rounded-md border border-line-strong bg-surface px-2 py-1.5"
              >
                <option value="all">All</option>
                <option value="extension">Extension scans</option>
                <option value="fixture-harness">Test fixtures</option>
              </select>
            )}
          </Field>
        </div>
      )}
      {visible.length === 0 ? (
        <p className="text-sm text-muted">
          {rows.length === 0 ? "No reports yet. Import one above." : "No reports match these filters."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Stored reports</caption>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Page
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Scanned
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  axe violations
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  axe review
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  PK issues
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  PK manual
                </th>
                <th scope="col" className="py-2 font-medium">
                  Source
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={`${r.storage}:${r.reportId}`} className="border-b border-line last:border-0">
                  <td className="max-w-[320px] py-2 pr-3">
                    <Link href={reportHref(r.reportId, r.storage)} className="font-medium underline-offset-2 hover:underline">
                      {r.title || "(untitled)"}
                    </Link>
                    <div className="truncate font-mono text-xs text-muted">{r.url}</div>
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-muted">{formatDate(r.scannedAt)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.axeViolations}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.axeNeedsReview}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.pkIssues}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.pkManual}</td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-1">
                      <MethodBadge method={r.method} />
                      <StorageBadge storage={r.storage} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
