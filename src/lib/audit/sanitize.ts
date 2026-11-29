import { MAX_HTML_SNIPPET_CHARS, MAX_SNIPPET_CHARS } from "./constants";

/**
 * Remove query string, fragment and credentials from a URL.
 * file: URLs keep only the file name so local paths are not leaked.
 * Anything that is not http(s)/file becomes "about:blank"-style placeholder.
 */
export function sanitizeUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return "invalid-url";
  }
  if (url.protocol === "file:") {
    const name = url.pathname.split("/").filter(Boolean).pop() ?? "";
    return `file:///…/${name}`;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return `${url.protocol}//`;
  }
  return `${url.protocol}//${url.host}${url.pathname}`;
}

/** Collapse whitespace and truncate a text excerpt. */
export function snippet(text: string, max = MAX_SNIPPET_CHARS): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

const SENSITIVE_ATTR =
  /^(value|data-[\w-]*|nonce|integrity|autocomplete|placeholder|[\w-]*(token|secret|password|passwd|csrf|session|auth|key|email|phone)[\w-]*)$/i;
const URL_ATTR = /^(href|src|action|formaction|poster|srcset|cite|data)$/i;

/**
 * Reduce an element's outerHTML (as given by axe) to its opening tag with
 * sensitive attribute values redacted and URL query strings removed.
 * The output is only ever displayed as plain text.
 */
export function sanitizeHtmlSnippet(html: string): string {
  const open = html.match(/^\s*<[a-zA-Z][^>]*>/);
  const tag = open ? open[0].trim() : html.trim().slice(0, MAX_HTML_SNIPPET_CHARS);
  const cleaned = tag.replace(
    /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g,
    (_m, name: string, _q, dq?: string, sq?: string, bare?: string) => {
      const val = dq ?? sq ?? bare ?? "";
      if (SENSITIVE_ATTR.test(name)) return `${name}="[redacted]"`;
      if (URL_ATTR.test(name)) return `${name}="${stripUrlQuery(val)}"`;
      return `${name}="${val.slice(0, 80)}"`;
    },
  );
  return cleaned.length > MAX_HTML_SNIPPET_CHARS
    ? `${cleaned.slice(0, MAX_HTML_SNIPPET_CHARS - 1)}…`
    : cleaned;
}

function stripUrlQuery(value: string): string {
  if (/^data:/i.test(value)) return "data:[omitted]";
  return value.replace(/[?#].*$/, "").slice(0, 120);
}
