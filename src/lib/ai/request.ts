import type { Finding, Report } from "@/lib/audit/schema";
import type { AiLanguage, ExplainRequest } from "./schema";

/** Build the minimal payload sent to /api/explain. No URL, title or report ID is sent. */
export function buildExplainRequest(report: Report, f: Finding, language: AiLanguage): ExplainRequest {
  return {
    consent: true,
    language,
    page: { lang: report.page.lang, dir: report.page.dir, computedDir: report.page.computedDir },
    finding: {
      ruleId: f.ruleId,
      source: f.source,
      status: f.status,
      severity: f.severity,
      title: f.title,
      description: f.description,
      wcag: f.wcag,
      remediation: f.remediation,
      nodes: f.nodes.slice(0, 5),
      evidence: f.evidence.slice(0, 5),
    },
  };
}
