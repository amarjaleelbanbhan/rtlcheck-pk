import { effectiveLang, selectorFor } from "../dom";
import { snippet } from "../sanitize";
import {
  countScripts,
  hasUrduIndicativeLetters,
  isArabicScriptLang,
  primarySubtag,
} from "../script";
import type { FindingNode } from "../schema";
import { makeFinding, type CustomRule } from "./types";

const MIN_ARABIC_LETTERS = 4;
/** Latin passage inside Arabic-script-lang content: at least this many words. */
const MIN_LATIN_WORDS = 4;

/**
 * PK-CONTENT-001: compare each text node's script with its effective lang.
 * Never a confirmed failure: script is not language.
 */
export const languageMetadataConsistency: CustomRule = ({ text, doc }) => {
  const arabicUnderLatinLang: FindingNode[] = [];
  const latinUnderArabicLang: FindingNode[] = [];
  const urduLettersUnderAr: FindingNode[] = [];
  const seen = new Set<Element>();
  let checked = 0;

  for (const item of text) {
    const c = countScripts(item.text);
    if (c.arabicLetters + c.latinLetters < 3) continue;
    checked++;
    const lang = effectiveLang(item.parent);
    const p = primarySubtag(lang);
    if (seen.has(item.parent)) continue;

    if (c.arabicLetters >= MIN_ARABIC_LETTERS && c.arabicLetters > c.latinLetters && !isArabicScriptLang(lang)) {
      seen.add(item.parent);
      arabicUnderLatinLang.push({
        selector: selectorFor(item.parent),
        summary: `Arabic-script text under lang=${lang ?? "(none)"}: "${snippet(item.text)}"${
          hasUrduIndicativeLetters(item.text) ? " (contains Urdu-indicative letters)" : ""
        }`,
      });
      continue;
    }

    if (isArabicScriptLang(lang) && c.arabicLetters === 0) {
      const words = item.text.match(/[A-Za-z]{2,}/g) ?? [];
      if (words.length >= MIN_LATIN_WORDS) {
        seen.add(item.parent);
        latinUnderArabicLang.push({
          selector: selectorFor(item.parent),
          summary: `${words.length} Latin-script words under lang=${lang}: "${snippet(item.text)}"`,
        });
        continue;
      }
    }

    if (p === "ar" && hasUrduIndicativeLetters(item.text)) {
      seen.add(item.parent);
      urduLettersUnderAr.push({
        selector: selectorFor(item.parent),
        summary: `Letters used in Urdu (ٹ ڈ ڑ ں ے) under lang=${lang}: "${snippet(item.text)}"`,
      });
    }
  }

  if (checked === 0) {
    return [
      makeFinding({
        ruleId: "PK-CONTENT-001",
        status: "not_assessed",
        title: "No text to compare against language metadata",
      }),
    ];
  }

  const out = [];
  if (arabicUnderLatinLang.length) {
    out.push(
      makeFinding({
        ruleId: "PK-CONTENT-001",
        status: "potential",
        key: "arabic-under-latin",
        title: `${arabicUnderLatinLang.length} Arabic-script passage(s) not marked with an Arabic-script lang`,
        description:
          "These elements contain mostly Arabic-script text, but their effective language (nearest lang attribute) is not an Arabic-script language. Screen readers may read Urdu with an English voice. WCAG 3.1.2 requires marking changes of language (except proper names, technical terms and some other exceptions).",
        nodes: arabicUnderLatinLang,
        nodeCount: arabicUnderLatinLang.length,
        evidence: [`Document lang: ${doc.documentElement.getAttribute("lang") ?? "(none)"}`],
      }),
    );
  }
  if (latinUnderArabicLang.length) {
    out.push(
      makeFinding({
        ruleId: "PK-CONTENT-001",
        status: "potential",
        severity: "minor",
        key: "latin-under-arabic",
        title: `${latinUnderArabicLang.length} Latin-script passage(s) inside Arabic-script-language content`,
        description:
          "These elements contain Latin-script passages of several words while their effective language is an Arabic-script language (e.g. ur). If the passage is English, mark it with lang=\"en\" so assistive technology switches voice.",
        nodes: latinUnderArabicLang,
        nodeCount: latinUnderArabicLang.length,
        evidence: [`Threshold: ≥${MIN_LATIN_WORDS} Latin words in one text node.`],
      }),
    );
  }
  if (urduLettersUnderAr.length) {
    out.push(
      makeFinding({
        ruleId: "PK-CONTENT-001",
        status: "potential",
        key: "urdu-under-ar",
        title: `${urduLettersUnderAr.length} passage(s) marked lang="ar" contain Urdu-indicative letters`,
        description:
          'Urdu content is sometimes mislabelled as Arabic. An Arabic voice/hyphenation/font selection will mispronounce or misrender Urdu. If the text is Urdu, use lang="ur". These letters also occur in Pashto, Sindhi and Punjabi.',
        nodes: urduLettersUnderAr,
        nodeCount: urduLettersUnderAr.length,
      }),
    );
  }
  if (out.length === 0) {
    out.push(
      makeFinding({
        ruleId: "PK-CONTENT-001",
        status: "passed",
        title: "Language metadata consistent with detected scripts",
        evidence: [`${checked} text node(s) compared against their effective lang.`],
      }),
    );
  }
  return out;
};
