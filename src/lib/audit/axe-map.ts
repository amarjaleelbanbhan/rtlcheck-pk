import type { AxeResults, ImpactValue, Result } from "axe-core";
import { MAX_NODES_PER_FINDING } from "./constants";
import { findingId } from "./hash";
import { sanitizeHtmlSnippet, snippet } from "./sanitize";
import type { Finding, FindingStatus, Severity } from "./schema";

/** "wcag111" -> "1.1.1", "wcag1410" -> "1.4.10". Level tags (wcag2aa) are ignored. */
export function wcagFromTags(tags: string[]): string[] {
  const out = new Set<string>();
  for (const t of tags) {
    const m = /^wcag(\d)(\d)(\d{1,2})$/.exec(t);
    if (m) out.add(`${m[1]}.${m[2]}.${m[3]}`);
  }
  return [...out];
}

function severity(impact: ImpactValue | undefined | null): Severity | null {
  return impact === "critical" || impact === "serious" || impact === "moderate" || impact === "minor"
    ? impact
    : null;
}

function targetToSelector(target: unknown): string {
  // axe target: string[] (frames / shadow DOM steps are nested arrays).
  if (!Array.isArray(target)) return String(target ?? "");
  return target
    .map((t) => (Array.isArray(t) ? t.join(" >>> ") : String(t)))
    .join(" ⟶ ");
}

/**
 * Convert an axe result to a Finding. Meaning is preserved:
 * violations -> "failed", incomplete -> "manual" (axe "needs review").
 * Incomplete results are never converted into passes.
 */
export function mapAxeResult(r: Result, status: FindingStatus): Finding {
  const nodes = r.nodes.slice(0, MAX_NODES_PER_FINDING).map((n) => ({
    selector: snippet(targetToSelector(n.target), 600),
    html: n.html ? sanitizeHtmlSnippet(n.html) : undefined,
    summary: n.failureSummary ? snippet(n.failureSummary, 1200) : undefined,
  }));
  return {
    id: findingId("axe", r.id, [status, ...nodes.map((n) => n.selector)]),
    ruleId: r.id,
    source: "axe",
    status,
    severity: severity(r.impact),
    title: snippet(r.help, 300),
    description: snippet(r.description, 2000),
    wcag: wcagFromTags(r.tags),
    tags: r.tags.slice(0, 40).map((t) => t.slice(0, 60)),
    references: r.helpUrl && /^https:\/\//.test(r.helpUrl)
      ? [{ label: `axe-core rule ${r.id} (Deque University)`, url: r.helpUrl.slice(0, 500) }]
      : [],
    nodes,
    nodeCount: r.nodes.length,
    evidence:
      status === "manual"
        ? ["axe-core could not determine a result automatically (\"needs review\")."]
        : [],
    remediation: snippet(r.help, 2000),
    manualVerification:
      status === "manual"
        ? "axe-core flagged these elements as needing human review. Inspect each one; this is neither a pass nor a confirmed failure."
        : undefined,
  };
}

export function mapAxeResults(results: AxeResults) {
  return {
    violations: results.violations.map((r) => mapAxeResult(r, "failed")),
    incomplete: results.incomplete.map((r) => mapAxeResult(r, "manual")),
    passes: results.passes.map((r) => ({ ruleId: r.id, nodeCount: r.nodes.length })),
    inapplicable: results.inapplicable.map((r) => r.id),
  };
}
