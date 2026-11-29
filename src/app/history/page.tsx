import type { Metadata } from "next";
import { ReportList } from "@/components/report-list";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Scan history</h1>
        <p className="text-sm text-muted">
          Reports stored in this browser and, when signed in to Firebase, in your account. Counts come from the stored reports.
        </p>
      </div>
      <ReportList filters />
    </div>
  );
}
