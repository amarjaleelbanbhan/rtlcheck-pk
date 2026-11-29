import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportView } from "@/components/report-view";

export const metadata: Metadata = { title: "Audit report" };

export default function ReportPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading report…</p>}>
      <ReportView />
    </Suspense>
  );
}
