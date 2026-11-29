"use client";

import { useSyncExternalStore } from "react";
import type { AiLanguage } from "@/lib/ai/schema";

/** Per-browser preferences in localStorage. Never contains report data. */
export interface Settings {
  theme: "system" | "light" | "dark";
  aiLanguage: AiLanguage;
  /** ISO timestamp of explicit consent to send finding data to Gemini, or null. */
  aiConsentAt: string | null;
}

const KEY = "rtlcheck-pk:settings";
export const DEFAULT_SETTINGS: Settings = { theme: "system", aiLanguage: "en", aiConsentAt: null };

let cache: Settings | null = null;
const listeners = new Set<() => void>();

function read(): Settings {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    cache = {
      theme: raw.theme === "light" || raw.theme === "dark" ? raw.theme : "system",
      aiLanguage: raw.aiLanguage === "ur" || raw.aiLanguage === "both" ? raw.aiLanguage : "en",
      aiConsentAt: typeof raw.aiConsentAt === "string" ? raw.aiConsentAt : null,
    };
  } catch {
    cache = { ...DEFAULT_SETTINGS };
  }
  return cache;
}

export function updateSettings(patch: Partial<Settings>) {
  cache = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage blocked: keep in memory for this session */
  }
  applyTheme(cache.theme);
  listeners.forEach((l) => l());
}

export function applyTheme(theme: Settings["theme"]) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_SETTINGS);
}

/** Inline script that sets the theme class before first paint (no flash). */
export const THEME_BOOT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(KEY)})||"{}");var t=s.theme;var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark"}}catch(e){}`;
