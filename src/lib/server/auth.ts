import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

if (typeof window !== "undefined") throw new Error("server/auth.ts must not be imported in the browser");

/**
 * Verifies Firebase ID tokens. Only the public project ID is needed:
 * firebase-admin checks the token signature against Google's public keys,
 * so no service-account credential is required for this.
 */
function projectId(): string | null {
  return process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || null;
}

export function authConfigured(): boolean {
  return !!projectId();
}

export async function verifyBearer(header: string | null): Promise<{ uid: string } | null> {
  const pid = projectId();
  if (!pid || !header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token || token.length > 4096) return null;
  const app = getApps().find((a) => a.name === "rtlcheck-verify") ?? initializeApp({ projectId: pid }, "rtlcheck-verify");
  try {
    const decoded = await getAuth(app).verifyIdToken(token);
    return { uid: decoded.uid };
  } catch {
    return null;
  }
}
