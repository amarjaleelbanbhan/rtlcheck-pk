"use client";

import { isFirebaseConfigured } from "@/lib/firebase/config";
import { GEMINI_KEY_HEADER, type ExplainErrorBody } from "./schema";

/** Headers for BYOK routes: the user's key in a header (never the URL) plus a Firebase ID token if configured. */
export async function byokHeaders(apiKey: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "content-type": "application/json", [GEMINI_KEY_HEADER]: apiKey };
  if (isFirebaseConfigured()) {
    const { idToken } = await import("@/lib/firebase/client");
    const token = await idToken();
    if (token) headers.authorization = `Bearer ${token}`;
  }
  return headers;
}

export function errorMessage(body: unknown, status: number): string {
  const e = body as Partial<ExplainErrorBody> | null;
  return typeof e?.message === "string" ? e.message : `Request failed (HTTP ${status}).`;
}
