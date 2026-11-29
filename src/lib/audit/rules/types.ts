import { MAX_EVIDENCE_PER_FINDING, MAX_NODES_PER_FINDING } from "../constants";
import { findingId } from "../hash";
import { RULES, type CustomRuleId } from "../registry";
import type { Finding, FindingNode, FindingStatus, Severity } from "../schema";
import type { TextItem } from "../dom";

export interface RuleContext {
  doc: Document;
  text: TextItem[];
  textTruncated: boolean;
}

export type CustomRule = (ctx: RuleContext) => Finding[];

interface MakeArgs {
  ruleId: CustomRuleId;
  status: FindingStatus;
  title?: string;
  description?: string;
  severity?: Severity | null;
  nodes?: FindingNode[];
  nodeCount?: number;
  evidence?: string[];
  /** Extra key so two findings of the same rule get different IDs. */
  key?: string;
}

/** Build a schema-shaped Finding from registry metadata plus scanner evidence. */
export function makeFinding(a: MakeArgs): Finding {
  const rule = RULES[a.ruleId];
  const nodes = (a.nodes ?? []).slice(0, MAX_NODES_PER_FINDING);
  const passedLike = a.status === "passed" || a.status === "not_assessed";
  return {
    id: findingId("rtlcheck", a.ruleId, [a.status, a.key ?? "", ...nodes.map((n) => n.selector)]),
    ruleId: a.ruleId,
    source: "rtlcheck",
    status: a.status,
    severity: a.severity !== undefined ? a.severity : passedLike ? null : rule.defaultSeverity,
    title: a.title ?? rule.name,
    description: a.description ?? rule.description,
    wcag: [...rule.wcag],
    tags: [...rule.basis.map((b) => `basis:${b}`), `confidence:${rule.confidence}`],
    references: [...rule.references],
    nodes,
    nodeCount: a.nodeCount ?? (a.nodes?.length ?? 0),
    evidence: (a.evidence ?? []).slice(0, MAX_EVIDENCE_PER_FINDING),
    remediation: rule.remediation,
    manualVerification: rule.manualVerification,
  };
}
