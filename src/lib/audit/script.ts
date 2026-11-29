/**
 * Script (writing system) detection helpers.
 *
 * Important limitation: Arabic script is shared by Urdu, Arabic, Persian,
 * Pashto, Sindhi, Punjabi (Shahmukhi) and others. Nothing here decides that
 * text IS Urdu. `hasUrduIndicativeLetters` only reports letters that are used
 * in Urdu orthography but not in standard Arabic; they also occur in other
 * languages (e.g. Pashto, Sindhi, Punjabi), so results are always "indicative".
 */

const ARABIC_SCRIPT =
  /[؀-ۿݐ-ݿࡰ-࢟ࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const ARABIC_SCRIPT_G = new RegExp(ARABIC_SCRIPT.source, "g");
/** Letters only (excludes Arabic-Indic digits, punctuation, diacritics). */
const ARABIC_LETTER_G =
  /[ؠ-يٮ-ۓەۮۯۺ-ۼۿݐ-ݿࢠ-ࣉﭐ-ﷻﹰ-ﻼ]/g;
const LATIN_LETTER_G = /[A-Za-zÀ-ɏ]/g;

/** ٹ ڈ ڑ ں ے ۓ ۂ — used in Urdu, absent from standard Arabic orthography. */
const URDU_INDICATIVE = /[ٹڈڑںےۓۂ]/;

/** Unicode bidi isolates/embeddings/overrides and marks. */
const BIDI_CONTROLS = /[‎‏؜‪-‮⁦-⁩]/;

/** Primary language subtags that are written right-to-left by default. */
export const RTL_LANGS = new Set([
  "ar", "arc", "ckb", "dv", "fa", "he", "iw", "ks", "ku-arab", "pnb", "ps",
  "sd", "skr", "syr", "ug", "ur", "yi", "bal", "brh",
]);

/** Languages normally written in Arabic script (subset used for metadata checks). */
export const ARABIC_SCRIPT_LANGS = new Set([
  "ar", "ckb", "fa", "ks", "pnb", "ps", "sd", "skr", "ug", "ur", "bal", "brh",
]);

export interface ScriptCounts {
  arabicLetters: number;
  latinLetters: number;
}

export function countScripts(text: string): ScriptCounts {
  return {
    arabicLetters: text.match(ARABIC_LETTER_G)?.length ?? 0,
    latinLetters: text.match(LATIN_LETTER_G)?.length ?? 0,
  };
}

export function hasArabicScript(text: string): boolean {
  return ARABIC_SCRIPT.test(text);
}

export function countArabicScriptChars(text: string): number {
  return text.match(ARABIC_SCRIPT_G)?.length ?? 0;
}

export function hasUrduIndicativeLetters(text: string): boolean {
  return URDU_INDICATIVE.test(text);
}

export function hasBidiControls(text: string): boolean {
  return BIDI_CONTROLS.test(text);
}

/** Lower-cased primary subtag of a BCP 47 tag, or null. "ur-PK" -> "ur". */
export function primarySubtag(lang: string | null | undefined): string | null {
  if (!lang) return null;
  const p = lang.trim().toLowerCase().split(/[-_]/)[0];
  return p || null;
}

/** True when the tag's script subtag or primary language implies RTL. */
export function isRtlLang(lang: string | null | undefined): boolean {
  if (!lang) return false;
  const lower = lang.trim().toLowerCase();
  if (/-(arab|hebr|syrc|thaa|nkoo|adlm|rohg)\b/.test(lower)) return true;
  if (/-(latn|cyrl|deva|guru)\b/.test(lower)) return false;
  const p = primarySubtag(lower);
  return p !== null && RTL_LANGS.has(p);
}

/** True when the tag normally denotes Arabic-script text. */
export function isArabicScriptLang(lang: string | null | undefined): boolean {
  if (!lang) return false;
  const lower = lang.trim().toLowerCase();
  if (/-arab\b/.test(lower)) return true;
  if (/-(latn|cyrl|deva|guru|hebr)\b/.test(lower)) return false;
  const p = primarySubtag(lower);
  return p !== null && ARABIC_SCRIPT_LANGS.has(p);
}

/** Syntactic BCP 47 check using Intl where available. */
export function isValidLangTag(lang: string): boolean {
  if (!/^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/.test(lang.trim())) return false;
  try {
    Intl.getCanonicalLocales(lang.trim());
    return true;
  } catch {
    return false;
  }
}
