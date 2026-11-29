/**
 * Shared constants for the scanner, the extension and the web app.
 * Keep SCANNER_VERSION in sync with package.json and extension/manifest.json
 * (scripts/build-extension.mjs checks this at build time).
 */
export const SCANNER_NAME = "RTLCheck PK";
export const SCANNER_VERSION = "0.1.0";
export const REPORT_SCHEMA_VERSION = 1 as const;

/** Imported report files larger than this are rejected before parsing. */
export const MAX_REPORT_BYTES = 2 * 1024 * 1024;

/** Per-finding caps so one noisy rule cannot blow up a report. */
export const MAX_NODES_PER_FINDING = 50;
export const MAX_EVIDENCE_PER_FINDING = 25;
export const MAX_SNIPPET_CHARS = 80;
export const MAX_HTML_SNIPPET_CHARS = 200;

/** Upper bound on text nodes the custom rules inspect, for performance. */
export const MAX_TEXT_NODES = 8000;
