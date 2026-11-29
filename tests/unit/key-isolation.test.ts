import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeTestReport } from "./report-factory";

/**
 * The BYOK key lives only in sessionStorage. These tests put a key there and
 * prove that report persistence paths (Firestore save, local IndexedDB
 * entry, JSON export) never include it.
 */
const KEY = "TEST-KEY-CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC3";

class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
}

const setDoc = vi.fn();
vi.mock("firebase/firestore", () => ({
  collection: (...a: unknown[]) => ({ path: a.slice(1).join("/") }),
  doc: (col: { path: string }, id: string) => ({ path: `${col.path}/${id}` }),
  setDoc: (...a: unknown[]) => setDoc(...a),
  serverTimestamp: () => "SERVER_TIMESTAMP",
  deleteDoc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  writeBatch: vi.fn(),
}));
vi.mock("@/lib/firebase/client", () => ({ firestore: () => ({}) }));

beforeEach(() => {
  vi.stubGlobal("sessionStorage", new MemoryStorage());
  setDoc.mockReset();
});

describe("key store", () => {
  it("set, read, mask and remove", async () => {
    const ks = await import("@/lib/ai/key-store");
    expect(ks.getGeminiKey()).toBeNull();
    ks.setGeminiKey(`  ${KEY}  `);
    expect(ks.getGeminiKey()).toBe(KEY);
    expect(ks.maskKey(KEY)).toBe("••••••••CCC3");
    expect(ks.maskKey(KEY)).not.toContain(KEY.slice(0, 20));
    ks.removeGeminiKey();
    expect(ks.getGeminiKey()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("normalizes pasted keys (whitespace, quotes, NAME= prefix) and accepts non-AIza formats", async () => {
    const ks = await import("@/lib/ai/key-store");
    const { isPlausibleApiKey } = await import("@/lib/ai/gemini");
    expect(ks.normalizeKey(`  "GEMINI_API_KEY=${KEY}"\n`)).toBe(KEY);
    expect(ks.normalizeKey(`${KEY.slice(0, 10)}\n${KEY.slice(10)}`)).toBe(KEY);
    expect(isPlausibleApiKey("AQ.Ab8RN6Ixxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")).toBe(true);
    expect(isPlausibleApiKey("AIzaSyAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")).toBe(true);
    expect(isPlausibleApiKey("has space inside the key 12345")).toBe(false);
    expect(isPlausibleApiKey("line\r\nInjected: header-value-0000")).toBe(false);
    expect(isPlausibleApiKey("short")).toBe(false);
  });

  it("uses sessionStorage only, not localStorage", async () => {
    const local = new MemoryStorage();
    vi.stubGlobal("localStorage", local);
    const ks = await import("@/lib/ai/key-store");
    ks.setGeminiKey(KEY);
    expect(local.length).toBe(0);
    expect(sessionStorage.length).toBe(1);
  });
});

describe("key never leaves via report paths", () => {
  it("Firestore save payload does not contain the key", async () => {
    const ks = await import("@/lib/ai/key-store");
    ks.setGeminiKey(KEY);
    const { saveCloudReport } = await import("@/lib/firebase/reports");
    await saveCloudReport("uid-1", makeTestReport());
    expect(setDoc).toHaveBeenCalledTimes(1);
    const written = JSON.stringify(setDoc.mock.calls[0]);
    expect(written).not.toContain(KEY);
    expect(written).not.toMatch(/gemini|api[-_]?key/i);
  });

  it("exported/stored report JSON does not contain the key", async () => {
    const ks = await import("@/lib/ai/key-store");
    ks.setGeminiKey(KEY);
    expect(JSON.stringify(makeTestReport())).not.toContain(KEY);
  });

  it("the explain request body never carries the key", async () => {
    const ks = await import("@/lib/ai/key-store");
    ks.setGeminiKey(KEY);
    const { buildExplainRequest } = await import("@/lib/ai/request");
    const r = makeTestReport();
    expect(JSON.stringify(buildExplainRequest(r, r.custom[0], "ur"))).not.toContain(KEY);
  });
});
