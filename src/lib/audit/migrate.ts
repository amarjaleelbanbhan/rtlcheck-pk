import { z } from "zod";
import { MAX_REPORT_BYTES, REPORT_SCHEMA_VERSION } from "./constants";
import { reportSchema, type Report } from "./schema";

export type ParseResult =
  | { ok: true; report: Report }
  | { ok: false; error: string; issues?: string[] };

/**
 * Migrations from older schema versions to the current one.
 * Key = version the migration upgrades FROM. v1 is the first published
 * version, so the table is empty; add `1: (r) => ({...r, schemaVersion: 2})`
 * when v2 ships.
 */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {};

function migrate(raw: Record<string, unknown>): Record<string, unknown> | string {
  let current = raw;
  const declared = current.schemaVersion;
  if (typeof declared !== "number" || !Number.isInteger(declared)) {
    return "Missing or invalid schemaVersion. This file does not look like an RTLCheck PK report.";
  }
  let version: number = declared;
  if (version > REPORT_SCHEMA_VERSION) {
    return `Report schema v${version} is newer than this app supports (v${REPORT_SCHEMA_VERSION}). Update RTLCheck PK.`;
  }
  while (version < REPORT_SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return `No migration available from schema v${version}.`;
    current = step(current);
    version = current.schemaVersion as number;
  }
  return current;
}

function formatIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 8).map((i) => {
    const path = i.path.length ? i.path.join(".") : "(root)";
    return `${path}: ${i.message}`;
  });
}

/** Validate an already-parsed JSON value. */
export function parseReportValue(value: unknown): ParseResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, error: "Report must be a JSON object." };
  }
  const migrated = migrate(value as Record<string, unknown>);
  if (typeof migrated === "string") return { ok: false, error: migrated };
  const parsed = reportSchema.safeParse(migrated);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Report failed validation.",
      issues: formatIssues(parsed.error),
    };
  }
  return { ok: true, report: parsed.data };
}

/** Validate raw JSON text (e.g. an uploaded file). Enforces the size limit first. */
export function parseReportText(text: string): ParseResult {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_REPORT_BYTES) {
    return {
      ok: false,
      error: `File is ${(bytes / 1024 / 1024).toFixed(2)} MB; the limit is ${MAX_REPORT_BYTES / 1024 / 1024} MB.`,
    };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }
  return parseReportValue(value);
}
