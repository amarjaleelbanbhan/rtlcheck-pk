import { effectiveDir, selectorFor } from "../dom";
import { sanitizeUrl, snippet } from "../sanitize";
import { countScripts } from "../script";
import type { FindingNode } from "../schema";
import { makeFinding, type CustomRule } from "./types";

/** Pairs of physical properties; flagged only when the two sides differ. */
const PAIRS: [string, string][] = [
  ["margin-left", "margin-right"],
  ["padding-left", "padding-right"],
  ["left", "right"],
  ["border-left-width", "border-right-width"],
];
/** Keyword properties whose physical values do not flip in RTL. */
const KEYWORD_PROPS = ["float", "clear", "text-align"];

const RTL_AWARE_SELECTOR = /\[dir|:dir\(|\brtl\b|\bltr\b/i;
const MAX_RULES = 5000;
const MAX_INLINE_ELEMENTS = 1000;

export interface PhysicalDecl {
  property: string;
  value: string;
}

/** Return physical (non-flipping) declarations in a CSSStyleDeclaration. */
export function physicalDeclarations(style: CSSStyleDeclaration): PhysicalDecl[] {
  const out: PhysicalDecl[] = [];
  for (const [a, b] of PAIRS) {
    const va = style.getPropertyValue(a).trim();
    const vb = style.getPropertyValue(b).trim();
    if (va === vb) continue; // symmetric (or both unset) flips harmlessly
    if (va) out.push({ property: a, value: va });
    if (vb) out.push({ property: b, value: vb });
  }
  for (const p of KEYWORD_PROPS) {
    const v = style.getPropertyValue(p).trim().toLowerCase();
    if (v === "left" || v === "right") out.push({ property: p, value: v });
  }
  return out;
}

function hasRtlContext(doc: Document, text: { text: string }[]): boolean {
  if (effectiveDir(doc.documentElement) === "rtl") return true;
  if (doc.body && effectiveDir(doc.body) === "rtl") return true;
  if (doc.querySelector("[dir=rtl i]")) return true;
  return text.some((t) => countScripts(t.text).arabicLetters >= 3);
}

interface StyleRuleLike {
  selectorText?: string;
  style?: CSSStyleDeclaration;
  cssRules?: CSSRuleList;
}

/** PK-STYLE-001: physical left/right CSS in an RTL context. */
export const physicalCss: CustomRule = ({ doc, text }) => {
  if (!hasRtlContext(doc, text)) {
    return [
      makeFinding({
        ruleId: "PK-STYLE-001",
        status: "not_assessed",
        title: "Not assessed: no RTL context on this page",
        evidence: ["Document is LTR and no RTL elements or Arabic-script text were found."],
      }),
    ];
  }

  const hits: FindingNode[] = [];
  let total = 0;
  let sheetsRead = 0;
  let sheetsBlocked = 0;
  let rulesSeen = 0;

  const visit = (rules: CSSRuleList, label: string) => {
    for (const rule of Array.from(rules) as StyleRuleLike[]) {
      if (++rulesSeen > MAX_RULES) return;
      if (rule.cssRules && !rule.style) {
        visit(rule.cssRules, label);
        continue;
      }
      if (!rule.style || !rule.selectorText) continue;
      if (RTL_AWARE_SELECTOR.test(rule.selectorText)) continue;
      const decls = physicalDeclarations(rule.style);
      if (!decls.length) continue;
      total += decls.length;
      hits.push({
        selector: snippet(rule.selectorText, 300),
        summary: `${label}: ${decls.map((d) => `${d.property}: ${snippet(d.value, 40)}`).join("; ")}`,
      });
    }
  };

  Array.from(doc.styleSheets).forEach((sheet, i) => {
    const label = sheet.href ? sanitizeUrl(sheet.href) : `inline <style> #${i + 1}`;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules; // throws SecurityError for cross-origin sheets
    } catch {
      sheetsBlocked++;
      return;
    }
    sheetsRead++;
    visit(rules, label);
  });

  const inline = Array.from(doc.querySelectorAll("[style]")).slice(0, MAX_INLINE_ELEMENTS);
  for (const el of inline) {
    const style = (el as HTMLElement).style;
    if (!style) continue;
    const decls = physicalDeclarations(style);
    if (!decls.length) continue;
    total += decls.length;
    hits.push({
      selector: selectorFor(el),
      summary: `style attribute: ${decls.map((d) => `${d.property}: ${snippet(d.value, 40)}`).join("; ")}`,
    });
  }

  const evidence = [
    `${sheetsRead} stylesheet(s) read, ${sheetsBlocked} not assessed (cross-origin, not readable by design), ${inline.length} element(s) with style attributes checked.`,
  ];
  if (rulesSeen > MAX_RULES) evidence.push(`Stopped after ${MAX_RULES} CSS rules.`);

  if (hits.length === 0) {
    return [
      makeFinding({
        ruleId: "PK-STYLE-001",
        status: sheetsRead === 0 && sheetsBlocked > 0 && inline.length === 0 ? "not_assessed" : "passed",
        title:
          sheetsRead === 0 && sheetsBlocked > 0
            ? "Stylesheets not readable (cross-origin)"
            : "No asymmetric physical left/right declarations found",
        evidence,
      }),
    ];
  }
  return [
    makeFinding({
      ruleId: "PK-STYLE-001",
      status: "potential",
      title: `${total} physical left/right declaration(s) in ${hits.length} rule(s)`,
      nodes: hits,
      nodeCount: hits.length,
      evidence,
    }),
  ];
};
