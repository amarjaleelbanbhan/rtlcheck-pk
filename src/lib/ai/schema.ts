import { z } from "zod";
import { findingSchema } from "@/lib/audit/schema";

export const AI_LANGUAGES = ["en", "ur", "both"] as const;
export type AiLanguage = (typeof AI_LANGUAGES)[number];

/**
 * What the browser may send to /api/explain. Only a minimal, already
 * sanitized subset of one finding: no page text beyond the scanner's short
 * evidence snippets, no URL query strings (URLs are never sent at all).
 */
export const explainRequestSchema = z
  .object({
    consent: z.literal(true),
    language: z.enum(AI_LANGUAGES),
    page: z.object({
      lang: z.string().max(100).nullable(),
      dir: z.string().max(20).nullable(),
      computedDir: z.enum(["ltr", "rtl"]),
    }),
    finding: findingSchema
      .pick({
        ruleId: true,
        source: true,
        status: true,
        severity: true,
        title: true,
        description: true,
        wcag: true,
        remediation: true,
      })
      .extend({
        nodes: z
          .array(z.object({ selector: z.string().max(600), html: z.string().max(400).optional(), summary: z.string().max(1200).optional() }))
          .max(5),
        evidence: z.array(z.string().max(600)).max(5),
      }),
  })
  .strict();
export type ExplainRequest = z.infer<typeof explainRequestSchema>;

/** Shape Gemini must return. Validated before anything reaches the UI. */
export const explanationSchema = z.object({
  summary: z.string().min(1).max(1500),
  summaryUrdu: z.string().max(2500).nullable(),
  whyItMatters: z.string().min(1).max(1500),
  remediationSteps: z.array(z.string().min(1).max(600)).min(1).max(8),
  codeExample: z
    .object({
      language: z.enum(["html", "css"]),
      before: z.string().max(1500).nullable(),
      after: z.string().min(1).max(1500),
    })
    .nullable(),
  manualChecks: z.array(z.string().min(1).max(500)).max(8),
});
export type Explanation = z.infer<typeof explanationSchema>;

export const explainResponseSchema = z.object({
  explanation: explanationSchema,
  model: z.string().max(100),
});
export type ExplainResponse = z.infer<typeof explainResponseSchema>;

export type ExplainErrorCode =
  | "ai_not_configured"
  | "auth_required"
  | "auth_not_configured"
  | "bad_request"
  | "payload_too_large"
  | "rate_limited"
  | "upstream_rate_limited"
  | "invalid_model_response"
  | "upstream_error";

export interface ExplainErrorBody {
  error: ExplainErrorCode;
  message: string;
}
