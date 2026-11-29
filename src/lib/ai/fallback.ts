import { getRule } from "@/lib/audit/registry";
import type { Finding } from "@/lib/audit/schema";
import { STATUS_LABEL } from "@/lib/audit/summary";

/**
 * Deterministic, non-AI explanation built from the rule registry (custom
 * rules) or axe-core's own help text. Always available, even with no
 * Gemini key or no network.
 */
export interface FallbackExplanation {
  summary: string;
  whyItMatters: string;
  remediation: string;
  manualChecks: string[];
  limitations: string | null;
}

export function fallbackExplanation(f: Finding): FallbackExplanation {
  const rule = f.source === "rtlcheck" ? getRule(f.ruleId) : undefined;
  const statusNote =
    f.status === "failed"
      ? "The automated check failed."
      : f.status === "potential"
        ? "This is a potential issue: a person must confirm it."
        : f.status === "manual"
          ? "The tool could not decide; a person must review it."
          : `Status: ${STATUS_LABEL[f.status]}.`;

  if (rule) {
    return {
      summary: `${rule.name}. ${statusNote}`,
      whyItMatters: rule.description,
      remediation: rule.remediation,
      manualChecks: [rule.manualVerification],
      limitations: rule.limitations,
    };
  }
  return {
    summary: `${f.title}. ${statusNote}`,
    whyItMatters: f.description,
    remediation: `${f.remediation}. See the axe-core rule documentation linked below for examples.`,
    manualChecks: [
      f.manualVerification ??
        "Automated tools detect only part of WCAG. Confirm the fix with keyboard and screen reader testing.",
    ],
    limitations: null,
  };
}
