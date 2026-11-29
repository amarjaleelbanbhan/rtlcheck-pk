import { effectiveDir, effectiveLang, selectorFor } from "../dom";
import { snippet } from "../sanitize";
import { countScripts, hasArabicScript, isRtlLang, primarySubtag } from "../script";
import type { FindingNode } from "../schema";
import { makeFinding, type CustomRule } from "./types";

/** PK-RTL-001: document base direction vs declared language. */
export const documentDirection: CustomRule = ({ doc }) => {
  const html = doc.documentElement;
  const lang = html.getAttribute("lang");
  const dirAttr = html.getAttribute("dir");
  const dirNorm = dirAttr?.trim().toLowerCase() ?? null;
  const htmlDir = effectiveDir(html);
  const bodyDir = doc.body ? effectiveDir(doc.body) : htmlDir;
  const evidence = [
    `<html lang="${lang ?? "(none)"}" dir="${dirAttr ?? "(none)"}">`,
    `Computed direction: html=${htmlDir}, body=${bodyDir}`,
  ];

  if (dirNorm !== null && !["ltr", "rtl", "auto"].includes(dirNorm)) {
    return [
      makeFinding({
        ruleId: "PK-RTL-001",
        status: "failed",
        title: "Invalid dir value on <html>",
        description: `dir="${snippet(dirAttr ?? "", 20)}" is not a valid value. Browsers ignore it, so the page falls back to LTR. Valid values: ltr, rtl, auto.`,
        nodes: [{ selector: "html", summary: `dir="${snippet(dirAttr ?? "", 20)}"` }],
        evidence,
      }),
    ];
  }

  if (!lang) {
    return [
      makeFinding({
        ruleId: "PK-RTL-001",
        status: "not_assessed",
        title: "Direction not assessed: no document language",
        description: "Without <html lang> the expected base direction cannot be determined. See PK-LANG-001.",
        evidence,
      }),
    ];
  }

  const rtlLang = isRtlLang(lang);
  const effective = htmlDir === "rtl" || bodyDir === "rtl" ? "rtl" : "ltr";

  if (dirNorm === "auto") {
    return [
      makeFinding({
        ruleId: "PK-RTL-001",
        status: "manual",
        title: 'Document uses dir="auto"',
        description:
          'dir="auto" picks the direction from the first strong character, which can flip the whole page if it starts with a Latin brand name or number. Prefer an explicit dir.',
        nodes: [{ selector: "html", summary: 'dir="auto"' }],
        evidence,
      }),
    ];
  }

  if (rtlLang && effective !== "rtl") {
    return [
      makeFinding({
        ruleId: "PK-RTL-001",
        status: "potential",
        title: `RTL language "${primarySubtag(lang)}" declared but document is LTR`,
        description:
          "The page declares a right-to-left language but its base direction resolves to LTR. Paragraph order, punctuation and alignment are likely to render incorrectly.",
        nodes: [{ selector: "html", summary: `lang="${lang}" with direction ${effective}` }],
        evidence,
      }),
    ];
  }

  if (rtlLang && effective === "rtl" && dirNorm !== "rtl") {
    return [
      makeFinding({
        ruleId: "PK-RTL-001",
        status: "potential",
        severity: "minor",
        title: "RTL direction set only by CSS",
        description:
          "The document renders RTL but <html> has no dir=\"rtl\". Direction is content semantics: W3C i18n recommends markup (dir attribute), so it survives when CSS fails to load, in reader modes and in some assistive technologies.",
        nodes: [{ selector: "html", summary: "CSS direction:rtl without dir attribute" }],
        evidence,
      }),
    ];
  }

  if (!rtlLang && effective === "rtl") {
    return [
      makeFinding({
        ruleId: "PK-RTL-001",
        status: "potential",
        title: `LTR language "${primarySubtag(lang)}" declared but document is RTL`,
        description:
          "The page declares a left-to-right language but renders right-to-left. Either lang or dir is likely wrong (common when an Urdu template is reused for English).",
        nodes: [{ selector: "html", summary: `lang="${lang}" with direction rtl` }],
        evidence,
      }),
    ];
  }

  return [
    makeFinding({
      ruleId: "PK-RTL-001",
      status: "passed",
      title: "Document direction matches declared language",
      nodes: [{ selector: "html" }],
      evidence,
    }),
  ];
};

const BLOCK_MIN_LETTERS = 3;
const ARABIC_SHARE = 0.6;

/** PK-RTL-002: Arabic-script or RTL-lang blocks that resolve to LTR. */
export const arabicScriptDirection: CustomRule = ({ text }) => {
  // Aggregate letters per parent element.
  const perEl = new Map<Element, { arabic: number; latin: number; words: number; sample: string }>();
  for (const item of text) {
    const c = countScripts(item.text);
    if (!c.arabicLetters && !c.latinLetters) continue;
    const prev = perEl.get(item.parent) ?? { arabic: 0, latin: 0, words: 0, sample: "" };
    prev.arabic += c.arabicLetters;
    prev.latin += c.latinLetters;
    prev.words += item.text.split(/\s+/).filter((w) => hasArabicScript(w)).length;
    if (!prev.sample && c.arabicLetters) prev.sample = item.text;
    perEl.set(item.parent, prev);
  }

  const flagged: FindingNode[] = [];
  let candidates = 0;
  for (const [el, c] of perEl) {
    const total = c.arabic + c.latin;
    const lang = effectiveLang(el);
    const arabicDominant = c.arabic >= BLOCK_MIN_LETTERS && c.arabic / total >= ARABIC_SHARE;
    const rtlMarked = isRtlLang(lang) && c.arabic > 0;
    if (!arabicDominant && !rtlMarked) continue;
    // A single Arabic-script word with no neutrals renders the same in either
    // direction (e.g. an "اردو" language link), so direction is irrelevant.
    if (c.words < 2) continue;
    candidates++;
    if (effectiveDir(el) === "ltr") {
      flagged.push({
        selector: selectorFor(el),
        summary: `${c.arabic} Arabic-script / ${c.latin} Latin letters; lang=${lang ?? "(none)"}; direction ltr. Text: "${snippet(c.sample)}"`,
      });
    }
  }

  if (candidates === 0) {
    return [
      makeFinding({
        ruleId: "PK-RTL-002",
        status: "not_assessed",
        title: "No Arabic-script text blocks found",
        evidence: ["No element contained predominantly Arabic-script text."],
      }),
    ];
  }
  if (flagged.length === 0) {
    return [
      makeFinding({
        ruleId: "PK-RTL-002",
        status: "passed",
        title: "Arabic-script text blocks are in an RTL context",
        evidence: [`${candidates} Arabic-script text block(s) all resolve to direction rtl.`],
      }),
    ];
  }
  return [
    makeFinding({
      ruleId: "PK-RTL-002",
      status: "potential",
      title: `${flagged.length} Arabic-script text block(s) rendered left-to-right`,
      nodes: flagged,
      nodeCount: flagged.length,
      evidence: [`${flagged.length} of ${candidates} Arabic-script text blocks resolve to direction ltr.`],
    }),
  ];
};
