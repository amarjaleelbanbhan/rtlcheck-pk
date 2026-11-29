import { createRemoteJWKSet, jwtVerify } from "jose";

if (typeof window !== "undefined") throw new Error("server/auth.ts must not be imported in the browser");

/**
 * Verifies Firebase ID tokens without firebase-admin (which failed to load in
 * the Vercel runtime). Follows Google's documented checks for third-party
 * verification: RS256 signature against the securetoken JWKS, iss, aud, exp,
 * iat, auth_time and a non-empty sub. Only the public project ID is needed.
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 */
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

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
  jwks ??= createRemoteJWKSet(new URL(JWKS_URL), { cooldownDuration: 30_000, cacheMaxAge: 3_600_000 });
  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ["RS256"],
      issuer: `https://securetoken.google.com/${pid}`,
      audience: pid,
      clockTolerance: 5,
    });
    const now = Math.floor(Date.now() / 1000);
    const sub = payload.sub;
    const authTime = payload.auth_time;
    if (typeof sub !== "string" || !sub || sub.length > 128) return null;
    if (typeof payload.iat !== "number" || payload.iat > now + 5) return null;
    if (typeof authTime !== "number" || authTime > now + 5) return null;
    return { uid: sub };
  } catch {
    return null;
  }
}
