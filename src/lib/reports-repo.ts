"use client";

import type { Report, ScanMethod } from "@/lib/audit/schema";
import { summarize } from "@/lib/audit/summary";
import { listLocal, getLocal, type ReportOrigin } from "@/lib/storage/local";

export type Storage = "local" | "cloud";

export interface ReportRow {
  reportId: string;
  storage: Storage;
  origin: ReportOrigin | null;
  title: string;
  url: string;
  scannedAt: string;
  importedAt: string | null;
  method: ScanMethod;
  axeViolations: number;
  axeNeedsReview: number;
  pkIssues: number;
  pkManual: number;
}

export async function listRows(uid: string | null): Promise<{ rows: ReportRow[]; cloudError: string | null }> {
  const local = await listLocal();
  const rows: ReportRow[] = local.map((e) => {
    const s = summarize(e.report);
    return {
      reportId: e.reportId,
      storage: "local",
      origin: e.origin,
      title: e.report.page.title,
      url: e.report.page.url,
      scannedAt: e.report.scan.startedAt,
      importedAt: e.importedAt,
      method: e.report.scan.method,
      axeViolations: s.axeViolations,
      axeNeedsReview: s.axeNeedsReview,
      pkIssues: s.custom.failed + s.custom.potential,
      pkManual: s.custom.manual,
    };
  });
  let cloudError: string | null = null;
  if (uid) {
    try {
      const { listCloudReports } = await import("@/lib/firebase/reports");
      for (const m of await listCloudReports(uid)) {
        rows.push({
          reportId: m.reportId,
          storage: "cloud",
          origin: null,
          title: m.title,
          url: m.url,
          scannedAt: m.scannedAt,
          importedAt: m.importedAt?.toISOString() ?? null,
          method: m.scanMethod,
          axeViolations: m.counts?.axeViolations ?? 0,
          axeNeedsReview: m.counts?.axeNeedsReview ?? 0,
          pkIssues: (m.counts?.pkFailed ?? 0) + (m.counts?.pkPotential ?? 0),
          pkManual: m.counts?.pkManual ?? 0,
        });
      }
    } catch (err) {
      cloudError = err instanceof Error ? err.message : String(err);
    }
  }
  rows.sort((a, b) => (b.importedAt ?? "").localeCompare(a.importedAt ?? ""));
  return { rows, cloudError };
}

export async function loadReport(
  id: string,
  storage: Storage,
  uid: string | null,
): Promise<{ report: Report; origin: ReportOrigin | null; fileName: string | null } | null> {
  if (storage === "cloud") {
    if (!uid) throw new Error("Sign-in required to open Firebase reports.");
    const { getCloudReport } = await import("@/lib/firebase/reports");
    const report = await getCloudReport(uid, id);
    return report ? { report, origin: null, fileName: null } : null;
  }
  const e = await getLocal(id);
  return e ? { report: e.report, origin: e.origin, fileName: e.fileName } : null;
}

export function reportHref(id: string, storage: Storage) {
  return `/report?id=${encodeURIComponent(id)}&store=${storage}`;
}

export function findingHref(id: string, storage: Storage, findingId: string) {
  return `/report/finding?id=${encodeURIComponent(id)}&store=${storage}&f=${encodeURIComponent(findingId)}`;
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
