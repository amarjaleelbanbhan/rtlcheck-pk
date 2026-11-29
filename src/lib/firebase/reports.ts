"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { parseReportText } from "@/lib/audit/migrate";
import type { Report } from "@/lib/audit/schema";
import { actionable, summarize } from "@/lib/audit/summary";
import { firestore } from "./client";

/** Must stay in sync with firebase/firestore.rules. */
export const MAX_PAYLOAD_CHARS = 900_000;

export interface CloudReportMeta {
  reportId: string;
  title: string;
  url: string;
  scannedAt: string;
  scanMethod: Report["scan"]["method"];
  importedAt: Date | null;
  counts: CloudCounts;
}

interface CloudCounts {
  axeViolations: number;
  axeNeedsReview: number;
  pkFailed: number;
  pkPotential: number;
  pkManual: number;
}

const reportsCol = (uid: string) => collection(firestore(), "users", uid, "reports");

/** Drop node lists down until the JSON fits in one Firestore document. */
export function compactForCloud(report: Report): string {
  let json = JSON.stringify(report);
  for (const keep of [20, 5, 1]) {
    if (json.length <= MAX_PAYLOAD_CHARS) break;
    const trim = (fs: Report["custom"]) => fs.map((f) => ({ ...f, nodes: f.nodes.slice(0, keep) }));
    json = JSON.stringify({
      ...report,
      axe: { ...report.axe, violations: trim(report.axe.violations), incomplete: trim(report.axe.incomplete) },
      custom: trim(report.custom),
    });
  }
  if (json.length > MAX_PAYLOAD_CHARS) throw new Error("Report is too large to store in Firestore even after trimming node lists.");
  return json;
}

export async function saveCloudReport(uid: string, report: Report): Promise<void> {
  const s = summarize(report);
  await setDoc(doc(reportsCol(uid), report.reportId), {
    schemaVersion: report.schemaVersion,
    title: report.page.title,
    url: report.page.url,
    scannedAt: report.scan.startedAt,
    scanMethod: report.scan.method,
    counts: {
      axeViolations: s.axeViolations,
      axeNeedsReview: s.axeNeedsReview,
      pkFailed: s.custom.failed,
      pkPotential: s.custom.potential,
      pkManual: s.custom.manual,
    },
    ruleIds: [...new Set([...report.axe.violations, ...report.axe.incomplete, ...report.custom].filter(actionable).map((f) => f.ruleId))].slice(0, 200),
    payload: compactForCloud(report),
    importedAt: serverTimestamp(),
  });
}

export async function listCloudReports(uid: string): Promise<CloudReportMeta[]> {
  const snap = await getDocs(query(reportsCol(uid), orderBy("importedAt", "desc"), limit(100)));
  return snap.docs.map((d) => {
    const v = d.data();
    return {
      reportId: d.id,
      title: String(v.title ?? ""),
      url: String(v.url ?? ""),
      scannedAt: String(v.scannedAt ?? ""),
      scanMethod: v.scanMethod === "fixture-harness" ? "fixture-harness" : "extension",
      importedAt: (v.importedAt as Timestamp | undefined)?.toDate?.() ?? null,
      counts: v.counts as CloudCounts,
    };
  });
}

/** Loads and re-validates a stored report; Firestore content is not trusted either. */
export async function getCloudReport(uid: string, reportId: string): Promise<Report | null> {
  const snap = await getDoc(doc(reportsCol(uid), reportId));
  if (!snap.exists()) return null;
  const parsed = parseReportText(String(snap.data().payload ?? ""));
  if (!parsed.ok) throw new Error(`Stored report failed validation: ${parsed.error}`);
  return parsed.report;
}

export async function deleteCloudReport(uid: string, reportId: string): Promise<void> {
  await deleteDoc(doc(reportsCol(uid), reportId));
}

export async function deleteAllCloudReports(uid: string): Promise<number> {
  const snap = await getDocs(reportsCol(uid));
  const batch = writeBatch(firestore());
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  return snap.size;
}
