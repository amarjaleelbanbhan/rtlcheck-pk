import { beforeAll, describe, expect, it, vi } from "vitest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";

/** Firebase ID token verification with a local test key pair (no network). */
let privateKey: CryptoKey;
let jwk: JWK;

vi.mock("jose", async (orig) => {
  const real = await orig<typeof import("jose")>();
  return { ...real, createRemoteJWKSet: () => createLocalJWKSet({ keys: [jwk] }) };
});

beforeAll(async () => {
  const kp = await generateKeyPair("RS256");
  privateKey = kp.privateKey;
  jwk = { ...(await exportJWK(kp.publicKey)), kid: "test-kid", alg: "RS256" };
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "rtlcheck-pk";
});

async function token(overrides: { iss?: string; aud?: string; sub?: string; exp?: number; authTime?: number } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ auth_time: overrides.authTime ?? now - 10 })
    .setProtectedHeader({ alg: "RS256", kid: "test-kid" })
    .setIssuer(overrides.iss ?? "https://securetoken.google.com/rtlcheck-pk")
    .setAudience(overrides.aud ?? "rtlcheck-pk")
    .setSubject(overrides.sub ?? "uid-123")
    .setIssuedAt(now - 10)
    .setExpirationTime(overrides.exp ?? now + 3600)
    .sign(privateKey);
}

describe("verifyBearer (Firebase ID token)", () => {
  it("accepts a valid token and returns the uid", async () => {
    const { verifyBearer } = await import("@/lib/server/auth");
    expect(await verifyBearer(`Bearer ${await token()}`)).toEqual({ uid: "uid-123" });
  });
  it("rejects wrong project (aud/iss), expired, future auth_time, empty sub, garbage", async () => {
    const { verifyBearer } = await import("@/lib/server/auth");
    const now = Math.floor(Date.now() / 1000);
    for (const t of [
      await token({ aud: "other-project" }),
      await token({ iss: "https://securetoken.google.com/other-project" }),
      await token({ exp: now - 60 }),
      await token({ authTime: now + 600 }),
      await token({ sub: "" }),
      "abc.def.ghi",
    ]) {
      expect(await verifyBearer(`Bearer ${t}`)).toBeNull();
    }
    expect(await verifyBearer(null)).toBeNull();
  });
});
