import type { Metadata } from "next";
import Link from "next/link";
import { FixtureLoader, ImportPanel } from "@/components/import-panel";
import { ReportList } from "@/components/report-list";
import { SetupStatus } from "@/components/setup-status";
import { Panel } from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted">Import a report exported by the extension. The dashboard never scans sites itself.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Import scan report" id="import">
          <ImportPanel />
        </Panel>
        <Panel title="Setup status" id="setup">
          <SetupStatus />
        </Panel>
      </div>
      <Panel
        title="Recent reports"
        id="recent"
        actions={
          <Link href="/history" className="text-sm underline">
            All history
          </Link>
        }
      >
        <ReportList limit={8} />
      </Panel>
      <Panel title="Test fixture reports" id="fixtures">
        <FixtureLoader />
      </Panel>
    </div>
  );
}
