import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildExplainRequest } from "@/lib/ai/request";
import { explainRequestSchema } from "@/lib/ai/schema";
import { fallbackExplanation } from "@/lib/ai/fallback";
import { resetRateLimits } from "@/lib/server/rate-limit";
import { makeTestReport } from "./report-factory";

const generateContent = vi.fn();
vi.mock("@google/genai", async (orig) => {
  const real = await orig<typeof import("@google/genai")>();
  return {
    ...real,
    GoogleGenAI: class {
      models = { generateContent };
    },
  };
});

const VALID = {
  summary: "The page declares Urdu but renders LTR.",
  summaryUrdu: null,
  whyItMatters: "Reading order breaks.",
  remediationSteps: ['Add dir="rtl" to <html>.'],
  codeExample: { language: "html", before: '<html lang="ur">', after: '<html lang="ur" dir="rtl">' },
  manualChecks: ["Check punctuation placement."],
};

function req(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/explain", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
  });
}

function payload() {
  const r = makeTestReport();
  const f = r.custom.find((x) => x.ruleId === "PK-RTL-001")!;
  return buildExplainRequest(r, f, "en");
}

describe("explain request payload", () => {
  it("contains no URL, title or report id", () => {
    const json = JSON.stringify(payload());
    expect(json).not.toContain("127.0.0.1");
    expect(json).not.toContain("unit test");
    expect(json).not.toContain("00000000-0000-4000-8000-000000000001");
    expect(explainRequestSchema.safeParse(payload()).success).toBe(true);
  });
  it("requires explicit consent and rejects unknown keys", () => {
    expect(explainRequestSchema.safeParse({ ...payload(), consent: false }).success).toBe(false);
    expect(explainRequestSchema.safeParse({ ...payload(), url: "https://x" }).success).toBe(false);
  });
});

describe("fallback explanation", () => {
  it("uses the rule registry for custom rules", () => {
    const r = makeTestReport();
    const f = r.custom.find((x) => x.ruleId === "PK-RTL-001")!;
    const fb = fallbackExplanation(f);
    expect(fb.summary).toMatch(/potential issue/);
    expect(fb.limitations).toBeTruthy();
  });
});

describe("POST /api/explain", () => {
  const env = { ...process.env };
  beforeEach(() => {
    resetRateLimits();
    generateContent.mockReset();
    vi.resetModules();
  });
  afterEach(() => {
    process.env = { ...env };
  });

  async function post(body: unknown, headers?: Record<string, string>) {
    const { POST } = await import("@/app/api/explain/route");
    const res = await POST(req(body, headers));
    return { status: res.status, body: await res.json() };
  }

  it("503 when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    expect((await post(payload())).body.error).toBe("ai_not_configured");
  });

  it("503 auth_not_configured when key set but Firebase project missing", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const r = await post(payload());
    expect(r.status).toBe(503);
    expect(r.body.error).toBe("auth_not_configured");
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("401 without a valid Firebase token", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo-project";
    const r = await post(payload(), { authorization: "Bearer not-a-real-token" });
    expect(r.status).toBe(401);
    expect(generateContent).not.toHaveBeenCalled();
  });

  describe("with ALLOW_UNAUTHENTICATED_AI (dev only)", () => {
    beforeEach(() => {
      process.env.GEMINI_API_KEY = "test-key";
      process.env.ALLOW_UNAUTHENTICATED_AI = "true";
      (process.env as Record<string, string>).NODE_ENV = "test";
    });

    it("returns a validated explanation", async () => {
      generateContent.mockResolvedValue({ text: JSON.stringify(VALID) });
      const r = await post(payload());
      expect(r.status).toBe(200);
      expect(r.body.explanation.summary).toBe(VALID.summary);
      const call = generateContent.mock.calls[0][0];
      expect(call.config.responseMimeType).toBe("application/json");
      expect(call.contents).toContain("<finding_data>");
    });

    it("502 when the model returns non-JSON", async () => {
      generateContent.mockResolvedValue({ text: "Sure! Here is your answer" });
      const r = await post(payload());
      expect(r.status).toBe(502);
      expect(r.body.error).toBe("invalid_model_response");
    });

    it("502 when the model JSON does not match the schema", async () => {
      generateContent.mockResolvedValue({ text: JSON.stringify({ summary: "x", verdict: "compliant" }) });
      expect((await post(payload())).body.error).toBe("invalid_model_response");
    });

    it("maps Gemini 429 to upstream_rate_limited", async () => {
      const { ApiError } = await import("@google/genai");
      generateContent.mockRejectedValue(new ApiError({ message: "quota", status: 429 }));
      const r = await post(payload());
      expect(r.status).toBe(429);
      expect(r.body.error).toBe("upstream_rate_limited");
    });

    it("strips script tags and event handlers from code examples", async () => {
      generateContent.mockResolvedValue({
        text: JSON.stringify({ ...VALID, codeExample: { language: "html", before: null, after: '<img src=x onerror="alert(1)"><script>alert(1)</script>' } }),
      });
      const r = await post(payload());
      expect(r.body.explanation.codeExample.after).not.toMatch(/onerror=|<script/i);
    });

    it("400 on invalid body and 413 on oversized body", async () => {
      expect((await post({ consent: true })).status).toBe(400);
      expect((await post("{bad")).status).toBe(400);
      expect((await post("x".repeat(17 * 1024))).status).toBe(413);
    });

    it("rate-limits per identity", async () => {
      generateContent.mockResolvedValue({ text: JSON.stringify(VALID) });
      const statuses = [];
      for (let i = 0; i < 7; i++) statuses.push((await post(payload())).status);
      expect(statuses.slice(0, 6).every((s) => s === 200)).toBe(true);
      expect(statuses[6]).toBe(429);
    });

    it("is ignored in production", async () => {
      (process.env as Record<string, string>).NODE_ENV = "production";
      delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      expect((await post(payload())).body.error).toBe("auth_not_configured");
    });
  });
});
