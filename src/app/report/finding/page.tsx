import type { Metadata } from "next";
import { Suspense } from "react";
import { FindingView } from "@/components/finding-view";

export const metadata: Metadata = { title: "Finding" };

export default function FindingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading finding…</p>}>
      <FindingView />
    </Suspense>
  );
}
