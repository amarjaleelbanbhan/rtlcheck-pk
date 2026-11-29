import type { ManualReviewItem, Reference, Severity } from "./schema";

/**
 * Registry of RTLCheck PK custom rules.
 *
 * `basis` separates where a requirement comes from:
 *  - "wcag":       a WCAG 2.2 success criterion maps directly to the check.
 *  - "dnp-draft":  DNP-G.110 STD v1.0 (Public Comment Draft, PILOT maturity,
 *                  8 Oct 2026, Pakistan Digital Authority). Scope: Federal
 *                  Government citizen-facing services. Not enacted; not a
 *                  certification scheme.
 *  - "heuristic":  RTLCheck PK engineering heuristic. Useful signal, not a
 *                  requirement from any standard.
 */
export type RuleBasis = "wcag" | "dnp-draft" | "heuristic";

export interface RuleDefinition {
  id: string;
  name: string;
  description: string;
  detection: string;
  confidence: "deterministic" | "heuristic";
  basis: RuleBasis[];
  wcag: string[];
  defaultSeverity: Severity;
  references: Reference[];
  remediation: string;
  manualVerification: string;
  limitations: string;
}

export const REF = {
  wcag22: { label: "WCAG 2.2 (W3C Recommendation)", url: "https://www.w3.org/TR/WCAG22/" },
  sc311: {
    label: "WCAG 2.2 SC 3.1.1 Language of Page",
    url: "https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html",
  },
  sc312: {
    label: "WCAG 2.2 SC 3.1.2 Language of Parts",
    url: "https://www.w3.org/WAI/WCAG22/Understanding/language-of-parts.html",
  },
  sc132: {
    label: "WCAG 2.2 SC 1.3.2 Meaningful Sequence (related)",
    url: "https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html",
  },
  dnp: {
    label: "DNP-G.110 STD v1.0 §7.1 (Public Comment Draft)",
    url: "https://standards.dnp.gov.pk/DNP-G-110",
  },
  i18nLang: {
    label: "W3C i18n: Declaring language in HTML",
    url: "https://www.w3.org/International/questions/qa-html-language-declarations",
  },
  i18nDir: {
    label: "W3C i18n: Structural markup and right-to-left text in HTML",
    url: "https://www.w3.org/International/questions/qa-html-dir",
  },
  i18nInline: {
    label: "W3C i18n: Inline markup and bidirectional text in HTML",
    url: "https://www.w3.org/International/articles/inline-bidi-markup/",
  },
  cssLogical: {
    label: "CSS Logical Properties and Values Level 1",
    url: "https://www.w3.org/TR/css-logical-1/",
  },
} satisfies Record<string, Reference>;

export const RULES = {
  "PK-LANG-001": {
    id: "PK-LANG-001",
    name: "Document language declared and valid",
    description:
      "The <html> element must declare the primary language of the page with a syntactically valid BCP 47 tag (e.g. en, en-PK, ur, ur-PK).",
    detection:
      "Reads the lang attribute on <html>; validates the tag syntax with a BCP 47 pattern and Intl.getCanonicalLocales.",
    confidence: "deterministic",
    basis: ["wcag", "dnp-draft"],
    wcag: ["3.1.1"],
    defaultSeverity: "serious",
    references: [REF.sc311, REF.dnp, REF.i18nLang],
    remediation:
      'Add a lang attribute to <html>, e.g. <html lang="ur" dir="rtl"> for an Urdu page or <html lang="en"> for an English page.',
    manualVerification:
      "Confirm the declared language matches the main language of the content. Overlaps with axe-core rules html-has-lang and html-lang-valid.",
    limitations:
      "Checks syntax, not whether the language matches the content (see PK-CONTENT-001 for a heuristic check).",
  },
  "PK-LANG-002": {
    id: "PK-LANG-002",
    name: "Urdu / English language option discoverable",
    description:
      "DNP-G.110 draft §7.1 asks general-public services to offer Urdu and English as co-equal options, selectable at the service entry point.",
    detection:
      'Looks for links/buttons that point to the other language: <link rel="alternate" hreflang>, <a hreflang>, or controls whose text is "اردو", "Urdu", or "English".',
    confidence: "heuristic",
    basis: ["dnp-draft", "heuristic"],
    wcag: [],
    defaultSeverity: "moderate",
    references: [REF.dnp],
    remediation:
      'Provide a visible language switch at the entry point, e.g. <a href="/ur/" lang="ur" hreflang="ur">اردو</a>, and keep the choice across the session.',
    manualVerification:
      "Verify the switch exists on the entry page, works with keyboard and screen reader, persists across the session, and that both versions contain equivalent information (cannot be automated).",
    limitations:
      "Only finds switches whose text or hreflang matches known patterns. Icon-only or script-driven switches may be missed. Applies under the DNP draft only to services meant for the general public.",
  },
  "PK-RTL-001": {
    id: "PK-RTL-001",
    name: "Document direction consistent with declared language",
    description:
      "A page whose primary language is written right-to-left (e.g. Urdu) should set dir=\"rtl\" on <html>; an LTR-language page should not be forced to RTL.",
    detection:
      "Compares the <html lang> primary subtag against the dir attribute and the computed CSS direction of <html> and <body>. Invalid dir values are reported.",
    confidence: "deterministic",
    basis: ["dnp-draft", "heuristic"],
    wcag: [],
    defaultSeverity: "serious",
    references: [REF.dnp, REF.i18nDir, REF.sc132],
    remediation:
      'Set the base direction in markup, not only in CSS: <html lang="ur" dir="rtl">. Use dir="ltr" (or omit dir) for English pages.',
    manualVerification:
      "Render the page and confirm punctuation, numbers, icons and reading order appear correctly in RTL. A correct dir attribute does not prove correct rendering.",
    limitations:
      "A matching dir attribute is necessary but not sufficient; it does not show that layout, icons or components mirror correctly.",
  },
  "PK-RTL-002": {
    id: "PK-RTL-002",
    name: "Arabic-script text rendered in an RTL context",
    description:
      "Blocks whose text is predominantly Arabic script (Urdu, Arabic, Persian, …) or that are marked with an RTL language should have an RTL base direction.",
    detection:
      "For each text-bearing element, counts Arabic-script vs Latin letters. Elements with at least two Arabic-script words that are ≥60% Arabic-script (or carry an RTL lang) but resolve to direction:ltr are reported. Single words are skipped because their rendering does not depend on direction.",
    confidence: "heuristic",
    basis: ["dnp-draft", "heuristic"],
    wcag: [],
    defaultSeverity: "moderate",
    references: [REF.dnp, REF.i18nDir, REF.sc132],
    remediation:
      'Put dir="rtl" (and the right lang) on the element or a container: <p lang="ur" dir="rtl">…</p>. Avoid using text-align:right as a substitute for direction.',
    manualVerification:
      "Check visually that sentence-final punctuation, parentheses and numbers sit in the correct position.",
    limitations:
      "Script detection cannot tell Urdu from other Arabic-script languages. Short labels and single words may legitimately be LTR inside a mixed UI.",
  },
  "PK-MIXED-001": {
    id: "PK-MIXED-001",
    name: "Mixed-direction text without isolation",
    description:
      "Text runs that combine Arabic-script and Latin-script words (e.g. an English product name inside an Urdu sentence) can be reordered incorrectly by the Unicode bidi algorithm unless the embedded run is isolated.",
    detection:
      "Finds single text nodes that contain both ≥2 Arabic-script letters and a Latin word of ≥2 letters, with no bidi control characters and no enclosing <bdi>/[dir] around the minority run.",
    confidence: "heuristic",
    basis: ["heuristic"],
    wcag: [],
    defaultSeverity: "minor",
    references: [REF.i18nInline, REF.sc132],
    remediation:
      'Wrap the opposite-direction run in an isolating element: <span dir="ltr" lang="en">Form A-12</span> or <bdi>…</bdi>.',
    manualVerification:
      "Inspect each reported string in the browser: many mixed strings render correctly. Report only those where the order is visibly wrong.",
    limitations:
      "Rendering problems depend on punctuation and numbers around the boundary; this rule flags candidates, not confirmed defects.",
  },
  "PK-CONTENT-001": {
    id: "PK-CONTENT-001",
    name: "Language metadata matches detected script",
    description:
      "Text in a different language from its surrounding content should be marked with lang (WCAG 3.1.2). Arabic-script text under an English lang, long Latin passages under an Urdu lang, and Urdu-indicative letters under lang=\"ar\" are flagged.",
    detection:
      "Compares each text node's script with the nearest ancestor lang attribute. Urdu-indicative letters: ٹ ڈ ڑ ں ے ۓ ۂ.",
    confidence: "heuristic",
    basis: ["wcag", "dnp-draft", "heuristic"],
    wcag: ["3.1.2"],
    defaultSeverity: "moderate",
    references: [REF.sc312, REF.dnp, REF.i18nLang],
    remediation:
      'Mark language changes: <span lang="ur">اردو</span> inside English content, <span lang="en">NADRA</span> inside Urdu content where the term is not part of Urdu usage.',
    manualVerification:
      "Decide whether each passage is a different language. Proper names, technical terms and words that have entered Urdu usage do not need lang under SC 3.1.2.",
    limitations:
      "Script is not language. Urdu-indicative letters also appear in Pashto, Sindhi, Punjabi and others. Never treated as a confirmed failure.",
  },
  "PK-STYLE-001": {
    id: "PK-STYLE-001",
    name: "Physical left/right CSS in an RTL context",
    description:
      "Physical properties (margin-left, padding-right, left:, float:right, text-align:left, border-left…) do not flip for RTL. Logical properties (margin-inline-start, inset-inline-end, text-align:start) do.",
    detection:
      "When the page has an RTL context, walks same-origin and inline stylesheets (CSSOM) and style attributes, and lists physical declarations. Rules whose selector already targets RTL ([dir=rtl], :dir(rtl), .rtl) are skipped. Cross-origin stylesheets are not read.",
    confidence: "heuristic",
    basis: ["heuristic"],
    wcag: [],
    defaultSeverity: "minor",
    references: [REF.cssLogical, REF.i18nDir],
    remediation:
      "Replace physical properties with logical ones: margin-left → margin-inline-start, padding-right → padding-inline-end, left → inset-inline-start, text-align:left → text-align:start, float:left → float:inline-start.",
    manualVerification:
      "Many physical declarations are intentional (e.g. symmetric values, icons that must not flip). Check the layout in RTL before changing them.",
    limitations:
      "Cross-origin stylesheets are skipped by browser security (CORS) and counted as not assessed. Declarations are not checked for whether they apply to rendered elements.",
  },
} as const satisfies Record<string, RuleDefinition>;

export type CustomRuleId = keyof typeof RULES;
export const RULE_LIST: RuleDefinition[] = Object.values(RULES);

export function getRule(id: string): RuleDefinition | undefined {
  return (RULES as Record<string, RuleDefinition>)[id];
}

/**
 * Checks that automated scanning cannot perform. Included in every report as
 * a checklist; these are not findings and say nothing about pass/fail.
 */
export const MANUAL_REVIEW_ITEMS: ManualReviewItem[] = [
  {
    id: "MR-TRANSLATION",
    title: "Urdu and English versions are equivalent",
    description:
      "Neither language version should omit information, functionality, warnings, error messages or legal notices available in the other. Translation meaning, plain language and cultural appropriateness need human review.",
    basis: "DNP-G.110 draft §7.1",
    references: [REF.dnp],
  },
  {
    id: "MR-LANG-SWITCH",
    title: "Language choice at entry point persists",
    description:
      "Language selection should be available at the service entry point and remain persistent across the session.",
    basis: "DNP-G.110 draft §7.1",
    references: [REF.dnp],
  },
  {
    id: "MR-RTL-RENDER",
    title: "RTL rendering checked in three browsers",
    description:
      "Urdu text and custom components should render correctly in RTL in at least a Chromium-based browser, Firefox and Safari (where applicable).",
    basis: "DNP-G.110 draft §7.1",
    references: [REF.dnp, REF.i18nDir],
  },
  {
    id: "MR-PLAIN-LANGUAGE",
    title: "Plain language in Urdu and English",
    description:
      "Citizen-facing content should be clear, direct and task-focused; avoid long sentences, unexplained abbreviations and bureaucratic wording.",
    basis: "DNP-G.110 draft §7.2",
    references: [REF.dnp],
  },
  {
    id: "MR-KEYBOARD",
    title: "Keyboard-only operation of critical journeys",
    description:
      "Complete each critical journey without a mouse. Check logical tab order (including in RTL), visible focus and no keyboard traps.",
    basis: "WCAG 2.2 SC 2.1.1, 2.1.2, 2.4.3, 2.4.7; DNP-G.110 draft §8, §9",
    references: [REF.wcag22, REF.dnp],
  },
  {
    id: "MR-SCREEN-READER",
    title: "Screen reader test with Urdu and English content",
    description:
      "Use a screen reader with an Urdu-capable voice. Confirm language switching, reading order of mixed text, and that names, roles and states are announced.",
    basis: "WCAG 2.2 SC 1.3.1, 3.1.2, 4.1.2; DNP-G.110 draft §8",
    references: [REF.wcag22, REF.dnp],
  },
  {
    id: "MR-ZOOM-REFLOW",
    title: "Zoom, reflow and text spacing",
    description:
      "Check 200% text resize, 320 CSS px reflow and text-spacing overrides, including Nastaliq text which needs more line height.",
    basis: "WCAG 2.2 SC 1.4.4, 1.4.10, 1.4.12",
    references: [REF.wcag22],
  },
  {
    id: "MR-LOW-BANDWIDTH",
    title: "Low-end device and constrained network",
    description:
      "Test on supported low-end devices and slow networks. Critical information must not depend solely on large media, animation or fast connections.",
    basis: "DNP-G.110 draft §7.3",
    references: [REF.dnp],
  },
];
