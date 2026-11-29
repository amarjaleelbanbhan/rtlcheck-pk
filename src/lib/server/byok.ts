import { NextResponse, type NextRequest } from "next/server";
import { isPlausibleApiKey } from "@/lib/ai/gemini";
import { GEMINI_KEY_HEADER, type ExplainErrorBody, type ExplainErrorCode } from "@/lib/ai/schema";
import { authConfigured, verifyBearer } from "./auth";
import { rateLimit } from "./rate-limit";

if (typeof window !== "undefined") throw new Error("byok.ts must not be imported in the browser");

/** Every AI response is per-user and must never be cached by browsers, CDNs or Next. */
export const NO_STORE = { "cache-control": "no-store, private", vary: "authorization" } as const;

/**
 * Client IP for rate limiting. Prefer the platform-set x-real-ip (Vercel
 * overwrites it), else the RIGHTMOST x-forwarded-for hop (added by the
 * nearest proxy; leftmost hops are client-controlled). Null if unknown.
 */
export function clientIp(req: NextRequest): string | null {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const hops = req.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  return hops?.length ? hops[hops.length - 1].slice(0, 64) : null;
}

export function fail(status: number, error: ExplainErrorCode, message: string, headers?: Record<string, string>) {
  return NextResponse.json<ExplainErrorBody>({ error, message }, { status, headers: { ...NO_STORE, ...headers } });
}

export const MISSING_KEY_MESSAGE = "Add your own Gemini API key in Settings to enable AI explanations.";

/**
 * Common gate for BYOK routes:
 * 1. Identity: Firebase ID token when Firebase is configured on this
 *    deployment; otherwise the client IP (local-only deployments).
 * 2. Rate limits per identity AND per client IP (protects this endpoint;
 *    Google enforces the user's own quota separately).
 * 3. The user's key from the X-Gemini-Api-Key header. It is returned to the
 *    caller as a local value only: never stored, cached or logged.
 */
export interface GateLimits {
  /** Per signed-in user (or per IP when Firebase is not configured). */
  perMinute: number;
  perDay: number;
  /** Per client IP, always applied, so minting new anonymous uids does not reset limits. */
  ipPerMinute: number;
  ipPerDay: number;
}

export async function gate(
  req: NextRequest,
  bucket: string,
  limits: GateLimits,
): Promise<{ ok: true; apiKey: string } | { ok: false; response: NextResponse }> {
  const ip = clientIp(req);
  // On Vercel the platform always sets x-real-ip; if it is missing we cannot
  // rate-limit reliably, so fail closed. Elsewhere (local `next start` without
  // a proxy) all callers share one "local" bucket.
  if (!ip && process.env.VERCEL === "1") {
    return { ok: false, response: fail(400, "bad_request", "Client address unavailable.") };
  }
  const ipId = `ip:${ip ?? "local"}`;

  let identity = ipId;
  if (authConfigured()) {
    const user = await verifyBearer(req.headers.get("authorization"));
    if (!user) return { ok: false, response: fail(401, "auth_required", "Sign in (guest sign-in is fine) to use AI features.") };
    identity = `uid:${user.uid}`;
  }

  const checks = [
    rateLimit(`${bucket}:${identity}:m`, limits.perMinute, 60_000),
    rateLimit(`${bucket}:${identity}:d`, limits.perDay, 86_400_000),
  ];
  if (identity !== ipId) {
    checks.push(
      rateLimit(`${bucket}:${ipId}:m`, limits.ipPerMinute, 60_000),
      rateLimit(`${bucket}:${ipId}:d`, limits.ipPerDay, 86_400_000),
    );
  }
  if (checks.some((c) => !c.ok)) {
    const retry = Math.max(...checks.map((c) => c.retryAfterS));
    return {
      ok: false,
      response: fail(429, "too_many_requests", `Too many requests to this server. Try again in ${retry} s.`, {
        "retry-after": String(retry),
      }),
    };
  }

  const apiKey = req.headers.get(GEMINI_KEY_HEADER)?.trim();
  if (!apiKey) return { ok: false, response: fail(400, "missing_api_key", MISSING_KEY_MESSAGE) };
  if (!isPlausibleApiKey(apiKey)) {
    return {
      ok: false,
      response: fail(
        400,
        "invalid_api_key",
        "That does not look like a Gemini API key (expected 20–300 characters with no spaces). Copy it again from Google AI Studio.",
      ),
    };
  }
  return { ok: true, apiKey };
}

/**
 * Wrap a route handler so an unexpected crash (e.g. a dependency failing to
 * load in the serverless runtime) returns JSON with the error class and Node
 * error code instead of an empty 500. Never includes headers, body or key.
 */
export function guarded(handler: (req: NextRequest) => Promise<NextResponse>) {
  return async (req: NextRequest) => {
    try {
      return await handler(req);
    } catch (err) {
      const name = err instanceof Error ? err.name : typeof err;
      const code = (err as { code?: unknown })?.code;
      console.error("[byok] handler crashed:", name, typeof code === "string" ? code : "");
      return fail(500, "upstream_error", `Server error (${name}${typeof code === "string" ? ` ${code}` : ""}).`);
    }
  };
}
