import { z } from "zod";
import {
  MAX_EVIDENCE_PER_FINDING,
  MAX_NODES_PER_FINDING,
  REPORT_SCHEMA_VERSION,
} from "./constants";

/**
 * Report schema v1.
 *
 * Every string and array is bounded. Imported reports are untrusted input:
 * the web app parses them with `parseReport` (see migrate.ts) and never
 * renders any field as HTML.
 */

const str = (max: number) => z.string().max(max);

export const FINDING_STATUSES = [
  "failed",
  "potential",
  "manual",
  "passed",
  "not_assessed",
] as const;
export const findingStatusSchema = z.enum(FINDING_STATUSES);
export type FindingStatus = z.infer<typeof findingStatusSchema>;

export const SEVERITIES = ["critical", "serious", "moderate", "minor"] as const;
export const severitySchema = z.enum(SEVERITIES);
export type Severity = z.infer<typeof severitySchema>;

export const FINDING_SOURCES = ["axe", "rtlcheck"] as const;
export const findingSourceSchema = z.enum(FINDING_SOURCES);
export type FindingSource = z.infer<typeof findingSourceSchema>;

export const referenceSchema = z.object({
  label: str(200),
  url: z
    .string()
    .max(500)
    .refine((u) => /^https:\/\//.test(u), "Reference URLs must use https"),
});
export type Reference = z.infer<typeof referenceSchema>;

export const findingNodeSchema = z.object({
  /** CSS selector path (axe `target`, or RTLCheck generated selector). */
  selector: str(600),
  /** Sanitized opening tag only; values of sensitive attributes redacted. Display as text. */
  html: str(400).optional(),
  /** Human-readable explanation of why this node was flagged. */
  summary: str(1200).optional(),
});
export type FindingNode = z.infer<typeof findingNodeSchema>;

export const findingSchema = z.object({
  id: str(120),
  ruleId: str(80),
  source: findingSourceSchema,
  status: findingStatusSchema,
  severity: severitySchema.nullable(),
  title: str(300),
  description: str(2000),
  /** WCAG success criterion numbers, e.g. "1.1.1". */
  wcag: z.array(z.string().regex(/^\d\.\d{1,2}\.\d{1,2}$/)).max(20),
  /** Raw rule tags (axe tags such as "wcag2a", "best-practice"). */
  tags: z.array(str(60)).max(40),
  references: z.array(referenceSchema).max(10),
  nodes: z.array(findingNodeSchema).max(MAX_NODES_PER_FINDING),
  /** Total affected nodes, which can exceed nodes.length when truncated. */
  nodeCount: z.number().int().min(0).max(1_000_000),
  /** Short factual evidence strings produced by the deterministic scanner. */
  evidence: z.array(str(600)).max(MAX_EVIDENCE_PER_FINDING),
  remediation: str(2000),
  /** What a human still has to verify. */
  manualVerification: str(1500).optional(),
});
export type Finding = z.infer<typeof findingSchema>;

export const passSummarySchema = z.object({
  ruleId: str(80),
  nodeCount: z.number().int().min(0).max(1_000_000),
});

export const manualReviewItemSchema = z.object({
  id: str(80),
  title: str(300),
  description: str(1500),
  basis: str(300),
  references: z.array(referenceSchema).max(5),
});
export type ManualReviewItem = z.infer<typeof manualReviewItemSchema>;

export const SCAN_METHODS = ["extension", "fixture-harness"] as const;
export const scanMethodSchema = z.enum(SCAN_METHODS);
export type ScanMethod = z.infer<typeof scanMethodSchema>;

export const reportSchema = z.object({
  schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
  reportId: z.string().regex(/^[a-zA-Z0-9-]{8,64}$/),
  tool: z.object({
    name: z.literal("RTLCheck PK"),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    axeVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  }),
  scan: z.object({
    method: scanMethodSchema,
    startedAt: z.iso.datetime(),
    durationMs: z.number().int().min(0).max(10 * 60 * 1000),
  }),
  page: z.object({
    url: z.string().max(2000),
    title: str(300),
    lang: str(100).nullable(),
    dir: str(20).nullable(),
    computedDir: z.enum(["ltr", "rtl"]),
    viewport: z.object({
      width: z.number().int().min(0).max(100_000),
      height: z.number().int().min(0).max(100_000),
      devicePixelRatio: z.number().min(0).max(20),
    }),
  }),
  axe: z.object({
    violations: z.array(findingSchema).max(300),
    incomplete: z.array(findingSchema).max(300),
    passes: z.array(passSummarySchema).max(300),
    inapplicable: z.array(str(80)).max(300),
  }),
  custom: z.array(findingSchema).max(100),
  manualReview: z.array(manualReviewItemSchema).max(50),
  notes: z.array(str(500)).max(30),
});
export type Report = z.infer<typeof reportSchema>;
