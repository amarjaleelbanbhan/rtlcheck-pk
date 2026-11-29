import { selectorFor } from "../dom";
import { snippet } from "../sanitize";
import { isValidLangTag, primarySubtag } from "../script";
import { makeFinding, type CustomRule } from "./types";

/** PK-LANG-001: <html lang> present and syntactically valid. */
export const langDeclared: CustomRule = ({ doc }) => {
  const html = doc.documentElement;
  const raw = html.getAttribute("lang") ?? html.getAttribute("xml:lang");
  const node = { selector: "html" };
  if (raw === null) {
    return [
      makeFinding({
        ruleId: "PK-LANG-001",
        status: "failed",
        title: "Document language is not declared",
        nodes: [{ ...node, summary: "<html> has no lang attribute." }],
        evidence: ["<html> element has no lang or xml:lang attribute."],
      }),
    ];
  }
  if (!raw.trim()) {
    return [
      makeFinding({
        ruleId: "PK-LANG-001",
        status: "failed",
        title: "Document language attribute is empty",
        nodes: [{ ...node, summary: 'lang="" declares the language as unknown.' }],
        evidence: ['<html lang=""> (empty value)'],
      }),
    ];
  }
  if (!isValidLangTag(raw)) {
    return [
      makeFinding({
        ruleId: "PK-LANG-001",
        status: "failed",
        title: "Document language tag is not valid BCP 47",
        nodes: [{ ...node, summary: `lang="${snippet(raw, 40)}" is not a valid language tag.` }],
        evidence: [`Declared lang="${snippet(raw, 40)}". Expected e.g. "ur", "ur-PK", "en".`],
      }),
    ];
  }
  return [
    makeFinding({
      ruleId: "PK-LANG-001",
      status: "passed",
      title: "Document language is declared",
      nodes: [node],
      evidence: [`<html lang="${snippet(raw, 40)}"> (primary subtag "${primarySubtag(raw)}")`],
    }),
  ];
};

const URDU_LABEL = /^\s*(اردو|urdu)\s*$/i;
const ENGLISH_LABEL = /^\s*(english|انگریزی|انگلش)\s*$/i;

/** PK-LANG-002: an Urdu/English language switch is discoverable. */
export const languageOption: CustomRule = ({ doc }) => {
  const primary = primarySubtag(doc.documentElement.getAttribute("lang"));
  const wantUrdu = primary !== "ur";
  const target = wantUrdu ? "Urdu" : "English";
  const hreflangTarget = wantUrdu ? "ur" : "en";
  const labelRe = wantUrdu ? URDU_LABEL : ENGLISH_LABEL;

  const candidates: { el: Element; why: string }[] = [];
  for (const el of Array.from(doc.querySelectorAll("link[rel~=alternate][hreflang], a[hreflang]"))) {
    if (primarySubtag(el.getAttribute("hreflang")) === hreflangTarget) {
      candidates.push({ el, why: `hreflang="${el.getAttribute("hreflang")}"` });
    }
  }
  for (const el of Array.from(doc.querySelectorAll("a, button, [role=button], [role=link], option"))) {
    const label = el.textContent ?? "";
    if (labelRe.test(label) || labelRe.test(el.getAttribute("aria-label") ?? "")) {
      candidates.push({ el, why: `control text "${snippet(label || el.getAttribute("aria-label") || "", 30)}"` });
    }
  }

  if (candidates.length === 0) {
    return [
      makeFinding({
        ruleId: "PK-LANG-002",
        status: "manual",
        title: `No ${target} language option detected`,
        description: `No link, button or hreflang alternate pointing to an ${target} version was found on this page. If this is a general-public service in scope of DNP-G.110 (draft), check whether a language switch exists elsewhere or is icon-only.`,
        evidence: [
          `Page primary language: ${primary ?? "(undeclared)"}. Searched for hreflang="${hreflangTarget}" and controls labelled ${wantUrdu ? '"اردو"/"Urdu"' : '"English"'}.`,
        ],
      }),
    ];
  }
  return [
    makeFinding({
      ruleId: "PK-LANG-002",
      status: "passed",
      title: `${target} language option found`,
      nodes: candidates.slice(0, 5).map((c) => ({ selector: selectorFor(c.el), summary: c.why })),
      nodeCount: candidates.length,
      evidence: candidates.slice(0, 5).map((c) => `Candidate switch: ${c.why}`),
    }),
  ];
};
