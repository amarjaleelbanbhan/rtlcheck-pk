import type { Finding, FindingStatus, Report, Severity } from "./schema";

export type StatusCounts = Record<FindingStatus, number>;
export type SeverityCounts = Record<Severity, number>;

export interface ReportSummary {
  axeViolations: number;
  axeViolationNodes: number;
  axeNeedsReview: number;
  axePasses: number;
  custom: StatusCounts;
  bySeverity: SeverityCounts;
  manualReviewItems: number;
}

export function allFindings(r: Report): Finding[] {
  return [...r.axe.violations, ...r.axe.incomplete, ...r.custom];
}

/** Findings that need attention (excludes passed and not_assessed). */
export function actionable(f: Finding): boolean {
  return f.status === "failed" || f.status === "potential" || f.status === "manual";
}

export function summarize(r: Report): ReportSummary {
  const custom: StatusCounts = { failed: 0, potential: 0, manual: 0, passed: 0, not_assessed: 0 };
  for (const f of r.custom) custom[f.status]++;
  const bySeverity: SeverityCounts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const f of allFindings(r)) {
    if ((f.status === "failed" || f.status === "potential") && f.severity) bySeverity[f.severity]++;
  }
  return {
    axeViolations: r.axe.violations.length,
    axeViolationNodes: r.axe.violations.reduce((n, f) => n + f.nodeCount, 0),
    axeNeedsReview: r.axe.incomplete.length,
    axePasses: r.axe.passes.length,
    custom,
    bySeverity,
    manualReviewItems: r.manualReview.length,
  };
}

export function findFinding(r: Report, id: string): Finding | undefined {
  return allFindings(r).find((f) => f.id === id);
}

export const STATUS_LABEL: Record<FindingStatus, string> = {
  failed: "Confirmed automated failure",
  potential: "Potential issue",
  manual: "Manual review required",
  passed: "Passed automated check",
  not_assessed: "Not assessed",
};

export const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, serious: 1, moderate: 2, minor: 3 };
