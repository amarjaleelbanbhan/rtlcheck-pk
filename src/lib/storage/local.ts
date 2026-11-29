"use client";

import { parseReportValue } from "@/lib/audit/migrate";
import type { Report } from "@/lib/audit/schema";

/**
 * Local-only report storage in IndexedDB. Data stays in this browser
 * profile and is never synchronised anywhere.
 */
const DB = "rtlcheck-pk";
const STORE = "reports";

export type ReportOrigin = "import" | "fixture";

export interface LocalEntry {
  reportId: string;
  origin: ReportOrigin;
  fileName: string | null;
  importedAt: string;
  report: Report;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available in this browser."));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "reportId" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open IndexedDB"));
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
    });
  } finally {
    db.close();
  }
}

export async function saveLocal(report: Report, origin: ReportOrigin, fileName: string | null): Promise<void> {
  const entry: LocalEntry = { reportId: report.reportId, origin, fileName, importedAt: new Date().toISOString(), report };
  await tx("readwrite", (s) => s.put(entry));
  notify();
}

/** Every read re-validates: IndexedDB content can be edited via devtools. */
function validEntry(raw: unknown): LocalEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Partial<LocalEntry>;
  const parsed = parseReportValue(e.report);
  if (!parsed.ok) return null;
  return {
    reportId: parsed.report.reportId,
    origin: e.origin === "fixture" ? "fixture" : "import",
    fileName: typeof e.fileName === "string" ? e.fileName.slice(0, 200) : null,
    importedAt: typeof e.importedAt === "string" ? e.importedAt : "",
    report: parsed.report,
  };
}

export async function listLocal(): Promise<LocalEntry[]> {
  const all = await tx<unknown[]>("readonly", (s) => s.getAll());
  return all
    .map(validEntry)
    .filter((e): e is LocalEntry => e !== null)
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt));
}

export async function getLocal(reportId: string): Promise<LocalEntry | null> {
  return validEntry(await tx<unknown>("readonly", (s) => s.get(reportId)));
}

export async function deleteLocal(reportId: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(reportId));
  notify();
}

export async function clearLocal(): Promise<void> {
  await tx("readwrite", (s) => s.clear());
  notify();
}

/** Simple change notification so lists refresh after import/delete. */
const listeners = new Set<() => void>();
export function onLocalChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  listeners.forEach((fn) => fn());
}
