import { connection, NextResponse, type NextRequest } from "next/server";
import { explainFinding, GeminiError, geminiModel } from "@/lib/ai/gemini";
import { explainRequestSchema } from "@/lib/ai/schema";
import { authConfigured } from "@/lib/server/auth";
import { fail, gate, guarded, NO_STORE } from "@/lib/server/byok";

const MAX_BODY_BYTES = 16 * 1024;

/**
 * POST /api/explain
 * Explains ONE scanner finding with Gemini using the CALLER'S OWN key
 * (header X-Gemini-Api-Key). There is no shared server key. The key is used
 * for this request only and is never stored or logged.
 */
export const POST = guarded(async function POST(req: NextRequest) {
  const g = await gate(req, "explain", { perMinute: 6, perDay: 100, ipPerMinute: 20, ipPerDay: 300 });
  if (!g.ok) return g.response;

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return fail(413, "payload_too_large", "Request body too large.");
  const raw = await readCapped(req, MAX_BODY_BYTES);
  if (raw === null) return fail(413, "payload_too_large", "Request body too large.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "bad_request", "Body must be JSON.");
  }
  const parsed = explainRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      400,
      "bad_request",
      `Invalid request: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
    );
  }

  try {
    const result = await explainFinding(g.apiKey, parsed.data);
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof GeminiError) return fail(err.httpStatus, err.code, err.message);
    // Log only the error class, never headers, key or upstream message.
    console.error("[api/explain] unexpected error:", err instanceof Error ? err.name : typeof err);
    return fail(502, "upstream_error", "The Gemini request failed.");
  }
});

/** GET /api/explain: public, non-secret configuration only. */
export async function GET() {
  await connection(); // read env at request time
  return NextResponse.json({ byok: true, model: geminiModel(), authRequired: authConfigured() }, { headers: NO_STORE });
}

/** Read the body as text, aborting as soon as it exceeds `max` bytes (content-length is advisory). */
async function readCapped(req: NextRequest, max: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
