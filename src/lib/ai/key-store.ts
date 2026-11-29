"use client";

import { useSyncExternalStore } from "react";

/**
 * The user's own Gemini API key (BYOK), kept in sessionStorage:
 * - survives navigation and reloads in this tab;
 * - is discarded by the browser when the tab/browser session ends;
 * - is never written to Firestore, IndexedDB, localStorage, reports or URLs.
 *
 * sessionStorage is NOT encrypted and is readable by any script running on
 * this origin, so an XSS bug on this site could read it.
 */
const KEY = "rtlcheck-pk:gemini-api-key";
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function getGeminiKey(): string | null {
  return read();
}

/** Clean common copy-paste artefacts: whitespace, quotes, a "GEMINI_API_KEY=" prefix. */
export function normalizeKey(value: string): string {
  const unquote = (s: string) => s.replace(/^["'`]+|["'`]+$/g, "");
  let v = unquote(value.replace(/\s+/g, ""));
  v = v.replace(/^(GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)=/i, "");
  return unquote(v);
}

export function setGeminiKey(value: string): void {
  sessionStorage.setItem(KEY, normalizeKey(value));
  listeners.forEach((l) => l());
}

export function removeGeminiKey(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked: nothing stored */
  }
  listeners.forEach((l) => l());
}

/** Last four characters only, for display. */
export function maskKey(key: string): string {
  return `••••••••${key.slice(-4)}`;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useGeminiKey(): string | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
