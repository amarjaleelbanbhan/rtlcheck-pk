import { connection, NextResponse, type NextRequest } from "next/server";
import {
  explainFinding,
  geminiConfig,
  GeminiInvalidResponseError,
  GeminiRateLimitError,
} from "@/lib/ai/gemini";
import { explainRequestSchema, type ExplainErrorBody, type ExplainErrorCode } from "@/lib/ai/schema";
import { authConfigured, verifyBearer } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";

const MAX_BODY_BYTES = 16 * 1024;
const PER_USER_PER_MINUTE = 6;
const PER_USER_PER_DAY = 100;

function fail(status: number, error: ExplainErrorCode, message: string, headers?: HeadersInit) {
  return NextResponse.json<ExplainErrorBody>({ error, message }, { status, headers });
}

/**
 * POST /api/explain
 * Explains ONE scanner finding with Gemini. Requires:
 *  - GEMINI_API_KEY on the server,
 *  - a Firebase ID token (Authorization: Bearer …) unless
 *    ALLOW_UNAUTHENTICATED_AI=true in a non-production environment,
 *  - an explicit consent flag in the body.
 */
export async function POST(req: NextRequest) {
  const { configured } = geminiConfig();
  if (!configured) {
    return fail(503, "ai_not_configured", "Gemini is not configured on this server (GEMINI_API_KEY missing). The built-in explanation is shown instead.");
  }

  // Authentication
  const allowAnon = process.env.ALLOW_UNAUTHENTICATED_AI === "true" && process.env.NODE_ENV !== "production";
  let identity: string;
  const user = await verifyBearer(req.headers.get("authorization"));
  if (user) {
    identity = `uid:${user.uid}`;
  } else if (allowAnon) {
    identity = `ip:${req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}`;
  } else if (!authConfigured()) {
    return fail(503, "auth_not_configured", "AI explanations require Firebase Authentication, which is not configured on this server.");
  } else {
    return fail(401, "auth_required", "Sign in (guest sign-in is fine) to request AI explanations.");
  }

  // Rate limits (best-effort, per instance)
  const minute = rateLimit(`${identity}:m`, PER_USER_PER_MINUTE, 60_000);
  const day = rateLimit(`${identity}:d`, PER_USER_PER_DAY, 86_400_000);
  if (!minute.ok || !day.ok) {
    const retry = Math.max(minute.retryAfterS, day.retryAfterS);
    return fail(429, "rate_limited", `Too many AI requests. Try again in ${retry} s.`, { "retry-after": String(retry) });
  }

  // Body size and validation
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return fail(413, "payload_too_large", "Request body too large.");
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return fail(413, "payload_too_large", "Request body too large.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "bad_request", "Body must be JSON.");
  }
  const parsed = explainRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(400, "bad_request", `Invalid request: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }

  try {
    const result = await explainFinding(parsed.data);
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof GeminiRateLimitError) {
      return fail(429, "upstream_rate_limited", "The Gemini free-tier quota is exhausted for now. Try again later; the built-in explanation is shown.");
    }
    if (err instanceof GeminiInvalidResponseError) {
      return fail(502, "invalid_model_response", "Gemini returned a response that failed validation, so it was discarded.");
    }
    console.error("[api/explain] upstream error:", err instanceof Error ? err.message : err);
    return fail(502, "upstream_error", "Gemini request failed. The built-in explanation is shown instead.");
  }
}

/** GET /api/explain: configuration status only (no secrets). */
export async function GET() {
  await connection(); // read env at request time, never prerender
  const { configured, model } = geminiConfig();
  return NextResponse.json(
    {
      aiConfigured: configured,
      model: configured ? model : null,
      authRequired: !(process.env.ALLOW_UNAUTHENTICATED_AI === "true" && process.env.NODE_ENV !== "production"),
      authConfigured: authConfigured(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
