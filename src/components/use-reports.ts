"use client";

import { useCallback, useEffect, useState } from "react";
import type { Report } from "@/lib/audit/schema";
import { listRows, loadReport, type ReportRow, type Storage } from "@/lib/reports-repo";
import { onLocalChange, type ReportOrigin } from "@/lib/storage/local";
import { useAuth } from "./providers";

export function useReportRows() {
  const { user, status, configured } = useAuth();
  const uid = user?.uid ?? null;
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => onLocalChange(refresh), [refresh]);
  useEffect(() => {
    if (configured && status === "loading") return;
    let cancelled = false;
    listRows(uid)
      .then((r) => {
        if (cancelled) return;
        setRows(r.rows);
        setCloudError(r.cloudError);
        setError(null);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [uid, status, configured, tick]);

  return { rows, error, cloudError, refresh };
}

type LoadState =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error"; message: string }
  | { state: "ready"; report: Report; origin: ReportOrigin | null; fileName: string | null };

export function useReport(id: string | null, storage: Storage): LoadState {
  const { user, status, configured } = useAuth();
  const uid = user?.uid ?? null;
  const key = `${storage}:${id ?? ""}:${uid ?? ""}`;
  // Result is tagged with the request key; a stale key means "loading".
  const [result, setResult] = useState<{ key: string; value: LoadState } | null>(null);
  const waitingForAuth = storage === "cloud" && configured && status === "loading";

  useEffect(() => {
    if (!id || waitingForAuth) return;
    let cancelled = false;
    loadReport(id, storage, uid)
      .then((r) => !cancelled && setResult({ key, value: r ? { state: "ready", ...r } : { state: "missing" } }))
      .catch((e) => !cancelled && setResult({ key, value: { state: "error", message: e instanceof Error ? e.message : String(e) } }));
    return () => {
      cancelled = true;
    };
  }, [id, storage, uid, key, waitingForAuth]);

  if (!id) return { state: "missing" };
  if (!result || result.key !== key) return { state: "loading" };
  return result.value;
}
