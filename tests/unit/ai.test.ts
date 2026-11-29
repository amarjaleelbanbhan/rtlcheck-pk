import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ApiError } from "@google/genai";
import { buildExplainRequest } from "@/lib/ai/request";
import { explainRequestSchema, GEMINI_KEY_HEADER } from "@/lib/ai/schema";
import { fallbackExplanation } from "@/lib/ai/fallback";
import { resetRateLimits } from "@/lib/server/rate-limit";
import { makeTestReport } from "./report-factory";

/**
 * Gemini SDK is mocked: no network, no real credentials. Each constructed
 * client records the apiKey it was given so tests can prove which key was
 * used for which request.
 */
const generateContent = vi.fn();
const constructedKeys: string[] = [];
vi.mock("@google/genai", async (orig) => {
  const real = await orig<typeof import("@google/genai")>();
  return {
    ...real,
    GoogleGenAI: class {
      models = { generateContent: (...a: unknown[]) => generateContent(this.apiKey, ...a) };
      apiKey: string;
      constructor(opts: { apiKey: string }) {
        this.apiKey = opts.apiKey;
        constructedKeys.push(opts.apiKey);
      }
    },
  };
});

// Obviously fake, shape-valid test keys.
const KEY_A = "TEST-KEY-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA1";
const KEY_B = "TEST-KEY-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB2";

const VALID = {
  summary: "The page declares Urdu but renders LTR.",
  summaryUrdu: null,
  whyItMatters: "Reading order breaks.",
  remediationSteps: ['Add dir="rtl" to <html>.'],
  codeExample: { language: "html", before: '<html lang="ur">', after: '<html lang="ur" dir="rtl">' },
  manualChecks: ["Check punctuation placement."],
};

function payload() {
  const r = makeTestReport();
  const f = r.custom.find((x) => x.ruleId === "PK-RTL-001")!;
  return buildExplainRequest(r, f, "en");
}

function req(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
  });
}

async function explain(body: unknown, headers?: Record<string, string>) {
  const { POST } = await import("@/app/api/explain/route");
  const res = await POST(req("/api/explain", body, headers));
  return { status: res.status, headers: res.headers, body: await res.json() };
}

async function testKey(headers?: Record<string, string>) {
  const { POST } = await import("@/app/api/gemini/test/route");
  const res = await POST(req("/api/gemini/test", {}, headers));
  return { status: res.status, headers: res.headers, body: await res.json() };
}

const withKey = (k: string, extra: Record<string, string> = {}) => ({ [GEMINI_KEY_HEADER]: k, ...extra });

describe("explain request payload", () => {
  it("contains no URL, title, report id or API key", () => {
    const json = JSON.stringify(payload());
    expect(json).not.toContain("127.0.0.1");
    expect(json).not.toContain("unit test");
    expect(json).not.toContain("00000000-0000-4000-8000-000000000001");
    expect(explainRequestSchema.safeParse(payload()).success).toBe(true);
  });
  it("requires explicit consent and rejects unknown keys (no apiKey field in body)", () => {
    expect(explainRequestSchema.safeParse({ ...payload(), consent: false }).success).toBe(false);
    expect(explainRequestSchema.safeParse({ ...payload(), url: "https://x" }).success).toBe(false);
    expect(explainRequestSchema.safeParse({ ...payload(), apiKey: KEY_A }).success).toBe(false);
  });
});

describe("fallback explanation", () => {
  it("uses the rule registry for custom rules", () => {
    const r = makeTestReport();
    const fb = fallbackExplanation(r.custom.find((x) => x.ruleId === "PK-RTL-001")!);
    expect(fb.summary).toMatch(/potential issue/);
    expect(fb.limitations).toBeTruthy();
  });
});

describe("BYOK routes", () => {
  const env = { ...process.env };
  let logs: string[];

  beforeEach(() => {
    resetRateLimits();
    generateContent.mockReset();
    constructedKeys.length = 0;
    vi.resetModules();
    delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID; // local-only deployment: IP identity
    delete process.env.GEMINI_API_KEY;
    logs = [];
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
        logs.push(a.map((x) => (x instanceof Error ? `${x.name} ${x.message} ${x.stack}` : String(x))).join(" "));
      });
    }
  });
  afterEach(() => {
    process.env = { ...env };
    vi.restoreAllMocks();
    // No key may ever appear in any console output.
    expect(logs.join("\n")).not.toContain(KEY_A);
    expect(logs.join("\n")).not.toContain(KEY_B);
  });

  it("missing key → 400 missing_api_key with the Settings hint; Gemini never called", async () => {
    const r = await explain(payload());
    expect(r.status).toBe(400);
    expect(r.body).toEqual({
      error: "missing_api_key",
      message: "Add your own Gemini API key in Settings to enable AI explanations.",
    });
    expect(constructedKeys).toEqual([]);
  });

  it("ignores a server GEMINI_API_KEY: no shared-key fallback", async () => {
    process.env.GEMINI_API_KEY = KEY_B;
    const r = await explain(payload());
    expect(r.body.error).toBe("missing_api_key");
    expect(constructedKeys).toEqual([]);
  });

  it("malformed key → 400 invalid_api_key without calling Google", async () => {
    const r = await explain(payload(), withKey("short"));
    expect(r.body.error).toBe("invalid_api_key");
    expect(constructedKeys).toEqual([]);
  });

  it("uses exactly the caller's key, per request, and never reuses it", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(VALID) });
    const a = await explain(payload(), withKey(KEY_A, { "x-forwarded-for": "10.0.0.1" }));
    const b = await explain(payload(), withKey(KEY_B, { "x-forwarded-for": "10.0.0.2" }));
    const none = await explain(payload(), { "x-forwarded-for": "10.0.0.3" });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(none.body.error).toBe("missing_api_key");
    expect(constructedKeys).toEqual([KEY_A, KEY_B]);
    expect(generateContent.mock.calls.map((c) => c[0])).toEqual([KEY_A, KEY_B]);
  });

  it("responses are no-store and never echo the key", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(VALID) });
    const r = await explain(payload(), withKey(KEY_A));
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(JSON.stringify(r.body)).not.toContain(KEY_A);
  });

  it("returns a validated explanation built from the finding", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(VALID) });
    const r = await explain(payload(), withKey(KEY_A));
    expect(r.body.explanation.summary).toBe(VALID.summary);
    const call = generateContent.mock.calls[0][1];
    expect(call.config.responseMimeType).toBe("application/json");
    expect(call.contents).toContain("<finding_data>");
    expect(call.contents).not.toContain(KEY_A);
  });

  it("502 invalid_model_response for non-JSON and off-schema output", async () => {
    generateContent.mockResolvedValueOnce({ text: "Sure! Here is your answer" });
    expect((await explain(payload(), withKey(KEY_A))).body.error).toBe("invalid_model_response");
    generateContent.mockResolvedValueOnce({ text: JSON.stringify({ summary: "x", verdict: "compliant" }) });
    expect((await explain(payload(), withKey(KEY_A))).body.error).toBe("invalid_model_response");
  });

  it("strips script tags and event handlers from code examples", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        ...VALID,
        codeExample: { language: "html", before: null, after: '<img src=x onerror="alert(1)"><script>alert(1)</script>' },
      }),
    });
    const r = await explain(payload(), withKey(KEY_A));
    expect(r.body.explanation.codeExample.after).not.toMatch(/onerror=|<script/i);
  });

  it("400 on invalid body and 413 on oversized body", async () => {
    expect((await explain({ consent: true }, withKey(KEY_A))).status).toBe(400);
    expect((await explain("{bad", withKey(KEY_A))).status).toBe(400);
    expect((await explain("x".repeat(17 * 1024), withKey(KEY_A))).status).toBe(413);
    // No content-length (streamed): still capped while reading.
    const { POST } = await import("@/app/api/explain/route");
    const stream = new ReadableStream({
      start(c) {
        for (let i = 0; i < 40; i++) c.enqueue(new TextEncoder().encode("x".repeat(1024)));
        c.close();
      },
    });
    const r = await POST(
      new NextRequest("http://localhost/api/explain", {
        method: "POST",
        body: stream,
        headers: withKey(KEY_A),
        duplex: "half",
      } as never),
    );
    expect(r.status).toBe(413);
  });

  it("rate-limits this endpoint per identity", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(VALID) });
    const statuses = [];
    for (let i = 0; i < 7; i++) statuses.push((await explain(payload(), withKey(KEY_A))).status);
    expect(statuses.slice(0, 6).every((s) => s === 200)).toBe(true);
    expect(statuses[6]).toBe(429);
  });

  it("requires a valid Firebase ID token when Firebase is configured", async () => {
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo-project";
    const r = await explain(payload(), withKey(KEY_A, { authorization: "Bearer not-a-real-token" }));
    expect(r.status).toBe(401);
    expect(constructedKeys).toEqual([]);
  });

  describe("Google error mapping (explain and test-connection)", () => {
    const cases: [string, unknown, number, string][] = [
      [
        "invalid key",
        new ApiError({ message: `API key not valid. Please pass a valid API key. key=${KEY_A}`, status: 400 }),
        400,
        "invalid_api_key",
      ],
      [
        "permission denied",
        new ApiError({ message: "Permission denied: API has not been enabled", status: 403 }),
        403,
        "permission_denied",
      ],
      ["unsupported model", new ApiError({ message: "models/x is not found", status: 404 }), 404, "model_not_found"],
      [
        "quota exceeded",
        new ApiError({ message: "Resource has been exhausted (e.g. check quota).", status: 429 }),
        429,
        "quota_exceeded",
      ],
      ["rate limit", new ApiError({ message: "Too many requests per minute", status: 429 }), 429, "rate_limited"],
      [
        "API unavailable",
        new ApiError({ message: "The service is currently unavailable", status: 503 }),
        503,
        "upstream_unavailable",
      ],
      ["network failure", new TypeError("fetch failed"), 504, "network_error"],
      ["timeout", Object.assign(new Error("aborted"), { name: "TimeoutError" }), 504, "network_error"],
    ];
    for (const [name, err, status, code] of cases) {
      it(`${name} → ${status} ${code}, no upstream text or key echoed`, async () => {
        generateContent.mockRejectedValue(err);
        for (const r of [await testKey(withKey(KEY_A)), await explain(payload(), withKey(KEY_A))]) {
          expect(r.status).toBe(status);
          expect(r.body.error).toBe(code);
          expect(JSON.stringify(r.body)).not.toContain(KEY_A);
          expect(r.headers.get("cache-control")).toContain("no-store");
        }
      });
    }
  });

  it("test-connection makes a real (mocked) minimal call with the configured model", async () => {
    process.env.GEMINI_MODEL = "gemini-test-model";
    generateContent.mockResolvedValue({ text: "OK" });
    const r = await testKey(withKey(KEY_A));
    expect(r.body).toEqual({ ok: true, model: "gemini-test-model" });
    const call = generateContent.mock.calls[0];
    expect(call[0]).toBe(KEY_A);
    expect(call[1].model).toBe("gemini-test-model");
    expect(call[1].config.maxOutputTokens).toBeLessThanOrEqual(5);
  });

  it("test-connection without a key does not report success", async () => {
    const r = await testKey();
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("missing_api_key");
  });

  it("GET status exposes no secret and no shared-key flag", async () => {
    process.env.GEMINI_API_KEY = KEY_B;
    // connection() needs a real request scope; stub it for this direct call.
    vi.doMock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));
    const { GET } = await import("@/app/api/explain/route");
    const body = await (await GET()).json();
    expect(body).toEqual({ byok: true, model: "gemini-3.5-flash-lite", authRequired: false });
    expect(JSON.stringify(body)).not.toContain(KEY_B);
  });
});

describe("rate limiter and client IP", () => {
  it("evicts oldest entries beyond the hard cap", async () => {
    const rl = await import("@/lib/server/rate-limit");
    rl.resetRateLimits();
    for (let i = 0; i < rl.MAX_BUCKETS + 50; i++) rl.rateLimit(`k${i}`, 1, 60_000);
    expect(rl.bucketCount()).toBe(rl.MAX_BUCKETS);
    rl.resetRateLimits();
  });

  it("uses x-real-ip, else the rightmost x-forwarded-for hop (leftmost is client-controlled)", async () => {
    const { clientIp } = await import("@/lib/server/byok");
    const mk = (h: Record<string, string>) => new NextRequest("http://localhost/x", { headers: h });
    expect(clientIp(mk({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" }))).toBe("1.1.1.1");
    expect(clientIp(mk({ "x-forwarded-for": "6.6.6.6, 2.2.2.2" }))).toBe("2.2.2.2");
    expect(clientIp(mk({}))).toBeNull();
  });

  it("spoofed leftmost x-forwarded-for does not reset the per-IP limit", async () => {
    resetRateLimits();
    generateContent.mockResolvedValue({ text: JSON.stringify(VALID) });
    const statuses = [];
    for (let i = 0; i < 7; i++)
      statuses.push((await explain(payload(), withKey(KEY_A, { "x-forwarded-for": `10.0.0.${i}, 203.0.113.5` }))).status);
    expect(statuses[6]).toBe(429);
  });

  it("fails closed on Vercel when the platform IP header is missing", async () => {
    resetRateLimits();
    constructedKeys.length = 0;
    process.env.VERCEL = "1";
    try {
      const r = await explain(payload(), withKey(KEY_A));
      expect(r.status).toBe(400);
      expect(constructedKeys).toEqual([]);
    } finally {
      delete process.env.VERCEL;
    }
  });
});
