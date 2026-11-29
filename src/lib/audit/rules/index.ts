import { collectText } from "../dom";
import type { Finding } from "../schema";
import { languageMetadataConsistency } from "./content";
import { langDeclared, languageOption } from "./lang";
import { mixedScript } from "./mixed";
import { arabicScriptDirection, documentDirection } from "./rtl";
import { physicalCss } from "./style";
import type { CustomRule, RuleContext } from "./types";

export const CUSTOM_RULES: { id: string; run: CustomRule }[] = [
  { id: "PK-LANG-001", run: langDeclared },
  { id: "PK-LANG-002", run: languageOption },
  { id: "PK-RTL-001", run: documentDirection },
  { id: "PK-RTL-002", run: arabicScriptDirection },
  { id: "PK-MIXED-001", run: mixedScript },
  { id: "PK-CONTENT-001", run: languageMetadataConsistency },
  { id: "PK-STYLE-001", run: physicalCss },
];

export function buildContext(doc: Document): RuleContext {
  const { items, truncated } = collectText(doc);
  return { doc, text: items, textTruncated: truncated };
}

/**
 * Run all custom rules. A rule that throws produces a `not_assessed`
 * finding with the error message instead of aborting the scan.
 */
export function runCustomRules(doc: Document): { findings: Finding[]; notes: string[] } {
  const ctx = buildContext(doc);
  const findings: Finding[] = [];
  const notes: string[] = [];
  if (ctx.textTruncated) notes.push("Custom text rules inspected only the first 8000 text nodes.");
  for (const rule of CUSTOM_RULES) {
    try {
      findings.push(...rule.run(ctx));
    } catch (err) {
      notes.push(`${rule.id} failed to run: ${err instanceof Error ? err.message.slice(0, 200) : "unknown error"}`);
      findings.push({
        id: `rtlcheck:${rule.id}:error`,
        ruleId: rule.id,
        source: "rtlcheck",
        status: "not_assessed",
        severity: null,
        title: `${rule.id} could not run`,
        description: "The rule threw an error on this page; no result is available.",
        wcag: [],
        tags: [],
        references: [],
        nodes: [],
        nodeCount: 0,
        evidence: [],
        remediation: "Report this as a scanner bug with the page URL.",
      });
    }
  }
  return { findings, notes };
}
