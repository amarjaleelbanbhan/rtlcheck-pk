import { MANUAL_REVIEW_ITEMS } from "@/lib/audit/registry";
import { runCustomRules } from "@/lib/audit/rules";
import type { Report } from "@/lib/audit/schema";
import { fixtureDoc } from "./helpers";

/**
 * Build a schema-valid report for validation tests from the real custom
 * rules run on a fixture page. axe sections are left empty because axe-core
 * is exercised in real Chromium by the Playwright tests, not in jsdom.
 */
export function makeTestReport(fixture = "wrong-direction.html"): Report {
  const { findings } = runCustomRules(fixtureDoc(fixture));
  return {
    schemaVersion: 1,
    reportId: "00000000-0000-4000-8000-000000000001",
    tool: { name: "RTLCheck PK", version: "0.1.0", axeVersion: "4.14.1" },
    scan: { method: "fixture-harness", startedAt: "2026-11-29T10:00:00.000Z", durationMs: 10 },
    page: {
      url: `http://127.0.0.1:4173/${fixture}`,
      title: "unit test",
      lang: "ur",
      dir: null,
      computedDir: "ltr",
      viewport: { width: 1280, height: 800, devicePixelRatio: 1 },
    },
    axe: { violations: [], incomplete: [], passes: [], inapplicable: [] },
    custom: findings,
    manualReview: MANUAL_REVIEW_ITEMS,
    notes: [],
  };
}
