import { MAX_TEXT_NODES } from "./constants";

/** Escape an identifier for use in a CSS selector (CSS.escape is not in every DOM impl). */
export function cssEscape(value: string): string {
  const g = globalThis as { CSS?: { escape?: (v: string) => string } };
  if (g.CSS?.escape) return g.CSS.escape(value);
  return value.replace(/^-?\d|[^a-zA-Z0-9_ -￿-]/g, (ch) => {
    const code = ch.codePointAt(0)!;
    return /\d/.test(ch) ? `\\3${ch} ` : `\\${code.toString(16)} `;
  });
}

/**
 * Build a reasonably short, unique CSS selector for an element.
 * Uses the nearest unique id as an anchor, otherwise tag:nth-of-type steps.
 */
export function selectorFor(el: Element): string {
  const doc = el.ownerDocument;
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node.nodeType === 1 && parts.length < 8) {
    if (node.id) {
      const idSel = `#${cssEscape(node.id)}`;
      try {
        if (doc.querySelectorAll(idSel).length === 1) {
          parts.unshift(idSel);
          return parts.join(" > ");
        }
      } catch {
        /* invalid selector; fall through to positional */
      }
    }
    const tag = node.tagName.toLowerCase();
    if (tag === "html" || tag === "body") {
      parts.unshift(tag);
      break;
    }
    const parent: Element | null = node.parentElement;
    if (!parent) {
      parts.unshift(tag);
      break;
    }
    const sameTag = Array.from(parent.children).filter((c) => c.tagName === node!.tagName);
    parts.unshift(
      sameTag.length > 1 ? `${tag}:nth-of-type(${sameTag.indexOf(node) + 1})` : tag,
    );
    node = parent;
  }
  return parts.join(" > ");
}

/** Effective language: nearest lang / xml:lang attribute (WCAG 3.1.2 semantics). */
export function effectiveLang(el: Element | null): string | null {
  let node: Element | null = el;
  while (node) {
    const lang = node.getAttribute("lang") ?? node.getAttribute("xml:lang");
    if (lang !== null) return lang.trim() || null;
    node = node.parentElement;
  }
  return null;
}

/**
 * Effective base direction. Prefers the computed CSS `direction` (covers
 * stylesheet rules like `direction: rtl`), falling back to the nearest dir
 * attribute when computed style is unavailable (e.g. test DOMs).
 * `dir="auto"` is resolved from the element's own first strong character.
 */
export function effectiveDir(el: Element): "ltr" | "rtl" {
  const win = el.ownerDocument.defaultView;
  let attrDir: string | null = null;
  let node: Element | null = el;
  while (node) {
    const d = node.getAttribute("dir")?.trim().toLowerCase();
    if (d === "ltr" || d === "rtl") {
      attrDir = d;
      break;
    }
    if (d === "auto") {
      attrDir = firstStrongDir(node.textContent ?? "") ?? "ltr";
      break;
    }
    node = node.parentElement;
  }
  try {
    const computed = win?.getComputedStyle(el).direction;
    if (computed === "rtl" || computed === "ltr") {
      // jsdom reports "ltr" without cascading dir attributes; trust attributes there.
      if (attrDir && computed === "ltr" && isJsdom(win)) return attrDir as "ltr" | "rtl";
      return computed;
    }
  } catch {
    /* ignore */
  }
  return (attrDir as "ltr" | "rtl" | null) ?? "ltr";
}

function isJsdom(win: Window | null | undefined): boolean {
  return !!win && /jsdom/i.test(win.navigator?.userAgent ?? "");
}

export function firstStrongDir(text: string): "ltr" | "rtl" | null {
  for (const ch of text) {
    if (/[֐-ࣿיִ-﷿ﹰ-﻿]/.test(ch)) {
      // Arabic-Indic digits are weak, not strong.
      if (/[٠-٩۰-۹]/.test(ch)) continue;
      return "rtl";
    }
    if (/[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/.test(ch)) return "ltr";
  }
  return null;
}

const SKIP_TAGS = new Set([
  "SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "INPUT", "SELECT",
  "OPTION", "SVG", "MATH", "CODE", "PRE", "KBD", "SAMP", "IFRAME", "OBJECT",
]);

export interface TextItem {
  node: Text;
  parent: Element;
  text: string;
}

/**
 * Collect visible-ish text nodes under body. Skips form fields,
 * editable regions, code and script content, so user-entered values are
 * never read. Hidden detection is attribute-based (hidden / aria-hidden).
 */
export function collectText(doc: Document, limit = MAX_TEXT_NODES): { items: TextItem[]; truncated: boolean } {
  const items: TextItem[] = [];
  const body = doc.body;
  if (!body) return { items, truncated: false };
  const walker = doc.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */, {
    acceptNode(n: Node) {
      const p = n.parentElement;
      if (!p) return 2; // FILTER_REJECT
      if (!(n.nodeValue ?? "").trim()) return 3; // FILTER_SKIP
      for (let e: Element | null = p; e; e = e.parentElement) {
        if (SKIP_TAGS.has(e.tagName.toUpperCase())) return 2;
        if (e.hasAttribute("hidden") || e.getAttribute("aria-hidden") === "true") return 2;
        if ((e as HTMLElement).isContentEditable || e.getAttribute("contenteditable") === "true") return 2;
      }
      return 1; // FILTER_ACCEPT
    },
  });
  let truncated = false;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (items.length >= limit) {
      truncated = true;
      break;
    }
    items.push({ node: n as Text, parent: (n as Text).parentElement!, text: n.nodeValue ?? "" });
  }
  return { items, truncated };
}
