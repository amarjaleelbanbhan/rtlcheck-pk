import type * as AxeNs from "axe-core";
import { mapAxeResults } from "./axe-map";
import { REPORT_SCHEMA_VERSION, SCANNER_NAME, SCANNER_VERSION } from "./constants";
import { effectiveDir } from "./dom";
import { MANUAL_REVIEW_ITEMS } from "./registry";
import { runCustomRules } from "./rules";
import { sanitizeUrl, snippet } from "./sanitize";
import { reportSchema, type Report, type ScanMethod } from "./schema";

type Axe = typeof AxeNs;

/** axe tags run by RTLCheck PK: WCAG 2.0/2.1/2.2 A + AA, plus best practices. */
export const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

export interface ScanOptions {
  axe: Axe;
  doc: Document;
  method: ScanMethod;
}

/**
 * Run axe-core and the custom rules against `doc` and return a validated
 * report. Runs inside the inspected page (extension content script) or a
 * test harness. Reads no form values, cookies or storage.
 */
export async function runScan({ axe, doc, method }: ScanOptions): Promise<Report> {
  const started = Date.now();
  const win = doc.defaultView;

  const axeResults = await axe.run(doc, {
    runOnly: { type: "tag", values: AXE_TAGS },
    resultTypes: ["violations", "incomplete"],
    // Keep element snippets small; we sanitize them again anyway.
    elementRef: false,
  });

  const custom = runCustomRules(doc);
  const html = doc.documentElement;

  const report: Report = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    reportId: globalThis.crypto.randomUUID(),
    tool: { name: SCANNER_NAME, version: SCANNER_VERSION, axeVersion: axe.version },
    scan: {
      method,
      startedAt: new Date(started).toISOString(),
      durationMs: Math.min(Date.now() - started, 10 * 60 * 1000),
    },
    page: {
      url: sanitizeUrl(doc.URL),
      title: snippet(doc.title || "(untitled)", 300),
      lang: html.getAttribute("lang") === null ? null : snippet(html.getAttribute("lang")!, 100),
      dir: html.getAttribute("dir") === null ? null : snippet(html.getAttribute("dir")!, 20),
      computedDir: effectiveDir(html),
      viewport: {
        width: Math.round(win?.innerWidth ?? 0),
        height: Math.round(win?.innerHeight ?? 0),
        devicePixelRatio: Math.min(win?.devicePixelRatio ?? 1, 20),
      },
    },
    axe: mapAxeResults(axeResults),
    custom: custom.findings,
    manualReview: MANUAL_REVIEW_ITEMS,
    notes: [
      "Automated checks find only a subset of accessibility barriers. This report is not a WCAG 2.2 conformance claim or a DNP-G.110 conformity declaration.",
      ...custom.notes,
      ...frameNote(doc),
    ],
  };

  // Validate our own output before it leaves the page.
  return reportSchema.parse(report);
}

function frameNote(doc: Document): string[] {
  const n = doc.querySelectorAll("iframe, frame").length;
  return n > 0
    ? [`Page contains ${n} iframe(s). Only the top-level document was scanned; frame content was not assessed.`]
    : [];
}
