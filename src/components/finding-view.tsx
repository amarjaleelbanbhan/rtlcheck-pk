"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getRule } from "@/lib/audit/registry";
import type { Finding, Report } from "@/lib/audit/schema";
import { findFinding, STATUS_LABEL } from "@/lib/audit/summary";
import { reportHref, type Storage } from "@/lib/reports-repo";
import { AiPanel } from "./ai-panel";
import { MethodBadge, SeverityBadge, SourceBadge, StatusBadge } from "./badges";
import { Notice, Panel } from "./ui";
import { useReportParams } from "./report-view";
import { useReport } from "./use-reports";

export function FindingView() {
  const { id, storage } = useReportParams();
  const fid = useSearchParams().get("f");
  const result = useReport(id, storage);
  if (result.state === "loading") return <p className="text-sm text-muted">Loading finding…</p>;
  if (result.state === "error") return <Notice tone="error">Could not open report: {result.message}</Notice>;
  if (result.state === "missing" || !fid) return <Notice tone="warn">Report not found. <Link className="underline" href="/history">Back to history</Link>.</Notice>;
  const finding = findFinding(result.report, fid);
  if (!finding)
    return (
      <Notice tone="warn">
        Finding not found in this report. <Link className="underline" href={reportHref(result.report.reportId, storage)}>Back to report</Link>.
      </Notice>
    );
  return <FindingBody report={result.report} finding={finding} storage={storage} />;
}

const BASIS_LABEL = {
  wcag: "WCAG 2.2 success criterion",
  "dnp-draft": "DNP-G.110 v1.0 draft requirement",
  heuristic: "RTLCheck PK engineering heuristic",
} as const;

function FindingBody({ report, finding: f, storage }: { report: Report; finding: Finding; storage: Storage }) {
  const rule = f.source === "rtlcheck" ? getRule(f.ruleId) : undefined;
  return (
    <div className="space-y-6">
      <Link href={reportHref(report.reportId, storage)} className="no-print inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden="true" /> {report.page.title}
      </Link>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <SourceBadge source={f.source} />
          <StatusBadge status={f.status} />
          <SeverityBadge severity={f.severity} />
          <MethodBadge method={report.scan.method} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{f.title}</h1>
        <p className="font-mono text-sm text-muted">{f.ruleId}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Panel title="What the scanner found" id="found">
            <p className="text-sm">{f.description}</p>
            {f.evidence.length > 0 && (
              <>
                <h3 className="mt-4 mb-1 text-xs font-medium tracking-wide text-muted uppercase">Evidence</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {f.evidence.map((e, i) => (
                    <li key={i} className="break-words">{e}</li>
                  ))}
                </ul>
              </>
            )}
          </Panel>

          <Panel title={`Affected elements (${f.nodeCount}${f.nodes.length < f.nodeCount ? `, ${f.nodes.length} listed` : ""})`} id="nodes">
            {f.nodes.length === 0 ? (
              <p className="text-sm text-muted">No element-level evidence for this finding (page-level result).</p>
            ) : (
              <ol className="space-y-3">
                {f.nodes.map((n, i) => (
                  <li key={i} className="rounded-md border border-line p-3 text-sm">
                    <div className="text-xs text-muted">Selector</div>
                    <pre className="font-mono text-xs break-all whitespace-pre-wrap">{n.selector}</pre>
                    {n.html && (
                      <>
                        <div className="mt-2 text-xs text-muted">Element (sanitized opening tag)</div>
                        <pre className="font-mono text-xs break-all whitespace-pre-wrap">{n.html}</pre>
                      </>
                    )}
                    {n.summary && <p className="mt-2 break-words whitespace-pre-line">{n.summary}</p>}
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel title="Recommended fix" id="fix">
            <p className="text-sm">{f.remediation}</p>
            {f.manualVerification && (
              <>
                <h3 className="mt-4 mb-1 text-xs font-medium tracking-wide text-muted uppercase">Manual verification</h3>
                <p className="text-sm">{f.manualVerification}</p>
              </>
            )}
          </Panel>

          <AiPanel report={report} finding={f} />
        </div>

        <div className="space-y-6">
          <Panel title="Rule reference" id="ref">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-muted">Status meaning</dt>
                <dd>{STATUS_LABEL[f.status]}</dd>
              </div>
              <div>
                <dt className="text-muted">WCAG 2.2 success criteria</dt>
                <dd className="font-mono text-xs">{f.wcag.length ? f.wcag.join(", ") : "None mapped directly"}</dd>
              </div>
              {rule && (
                <>
                  <div>
                    <dt className="text-muted">Requirement basis</dt>
                    <dd>
                      <ul className="list-disc pl-5">
                        {rule.basis.map((b) => (
                          <li key={b}>{BASIS_LABEL[b]}</li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Detection</dt>
                    <dd>{rule.detection}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Confidence</dt>
                    <dd>{rule.confidence}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Limitations</dt>
                    <dd>{rule.limitations}</dd>
                  </div>
                </>
              )}
              {f.source === "axe" && (
                <div>
                  <dt className="text-muted">axe tags</dt>
                  <dd className="font-mono text-xs break-words">{f.tags.join(" ")}</dd>
                </div>
              )}
              <div>
                <dt className="text-muted">References</dt>
                <dd>
                  <ul className="space-y-1">
                    {f.references.map((r) => (
                      <li key={r.url}>
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 underline break-words">
                          {r.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}
