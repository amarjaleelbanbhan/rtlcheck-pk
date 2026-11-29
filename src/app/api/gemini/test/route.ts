import { NextResponse, type NextRequest } from "next/server";
import { GeminiError, testGeminiKey } from "@/lib/ai/gemini";
import { fail, gate, guarded, NO_STORE } from "@/lib/server/byok";

/**
 * POST /api/gemini/test
 * Makes one minimal generateContent call ("Reply with OK", 5 output tokens)
 * with the caller's own key and the configured model. Success means Google
 * accepted the key for that model, not merely that a key was entered.
 */
export const POST = guarded(async function POST(req: NextRequest) {
  const g = await gate(req, "keytest", { perMinute: 5, perDay: 50, ipPerMinute: 10, ipPerDay: 60 });
  if (!g.ok) return g.response;
  try {
    const { model } = await testGeminiKey(g.apiKey);
    return NextResponse.json({ ok: true, model }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof GeminiError) return fail(err.httpStatus, err.code, err.message);
    console.error("[api/gemini/test] unexpected error:", err instanceof Error ? err.name : typeof err);
    return fail(502, "upstream_error", "The Gemini request failed.");
  }
});
