import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseReportValue } from "../../src/lib/audit/migrate";
import type { Report } from "../../src/lib/audit/schema";

/**
 * Runs the real bundled scanner (axe-core + custom rules) in Chromium against
 * the fixture pages. Reports are written to fixtures/reports/ and are labelled
 * scan.method = "fixture-harness" (test data, not a scan of a real site).
 */
const SCANNER = join(__dirname, "../../dist/extension-test/scanner.js");
const OUT = join(__dirname, "../../fixtures/reports");

async function scanFixture(page: Page, name: string): Promise<Report> {
  await page.goto(`http://127.0.0.1:4173/${name}`);
  await page.addScriptTag({ path: SCANNER });
  const raw = await page.evaluate(() =>
    (globalThis as unknown as { __rtlcheckScan: (m: string) => Promise<unknown> }).__rtlcheckScan("fixture-harness"),
  );
  const parsed = parseReportValue(raw);
  if (!parsed.ok) throw new Error(`${parsed.error} ${parsed.issues?.join("; ")}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, name.replace(/\.html$/, ".json")), JSON.stringify(parsed.report, null, 2) + "\n");
  return parsed.report;
}

const axeIds = (r: Report) => r.axe.violations.map((v) => v.ruleId);
const custom = (r: Report, id: string) => r.custom.filter((f) => f.ruleId === id).map((f) => f.status);

test("accessible English fixture: no axe violations, no PK failures", async ({ page }) => {
  const r = await scanFixture(page, "en-accessible.html");
  expect(r.tool.axeVersion).toMatch(/^4\./);
  expect(axeIds(r)).toEqual([]);
  expect(r.custom.filter((f) => f.status === "failed" || f.status === "potential")).toEqual([]);
  expect(r.page.lang).toBe("en");
  expect(r.page.url).toBe("http://127.0.0.1:4173/en-accessible.html");
});

test("accessible Urdu RTL fixture: no axe violations, no PK failures", async ({ page }) => {
  const r = await scanFixture(page, "ur-accessible.html");
  expect(axeIds(r)).toEqual([]);
  expect(r.custom.filter((f) => f.status === "failed" || f.status === "potential")).toEqual([]);
  expect(r.page.computedDir).toBe("rtl");
});

test("missing-lang fixture: axe finds lang, alt, label and button-name failures", async ({ page }) => {
  const r = await scanFixture(page, "missing-lang.html");
  expect(axeIds(r)).toEqual(expect.arrayContaining(["html-has-lang", "image-alt", "label", "button-name"]));
  expect(custom(r, "PK-LANG-001")).toEqual(["failed"]);
});

test("wrong-direction fixture: PK-RTL-001/002 and lang=ar mislabel", async ({ page }) => {
  const r = await scanFixture(page, "wrong-direction.html");
  expect(custom(r, "PK-RTL-001")).toEqual(["potential"]);
  expect(custom(r, "PK-RTL-002")).toEqual(["potential"]);
  expect(r.custom.some((f) => f.ruleId === "PK-CONTENT-001" && f.title.includes('lang="ar"'))).toBe(true);
});

test("mixed-script fixture: un-isolated run and unmarked Urdu passage", async ({ page }) => {
  const r = await scanFixture(page, "mixed-script.html");
  expect(custom(r, "PK-MIXED-001")).toEqual(["manual"]);
  expect(custom(r, "PK-CONTENT-001")).toContain("potential");
});

test("physical-css fixture: physical declarations in real CSSOM", async ({ page }) => {
  const r = await scanFixture(page, "physical-css.html");
  const f = r.custom.find((x) => x.ruleId === "PK-STYLE-001")!;
  expect(f.status).toBe("potential");
  expect(f.nodes.map((n) => n.selector).join(" ")).toContain(".card");
});

test("cross-origin stylesheet is reported as not assessed, not bypassed", async ({ page }) => {
  await page.route("http://127.0.0.1:4173/xo.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="ur" dir="rtl"><head><title>xo</title><link rel="stylesheet" href="http://localhost:4173/never.css"></head><body><p>یہ ایک ٹیسٹ ہے</p></body></html>',
    }),
  );
  await page.route("http://localhost:4173/never.css", (route) =>
    route.fulfill({ contentType: "text/css", body: ".x{margin-left:3px}" }),
  );
  await page.goto("http://127.0.0.1:4173/xo.html");
  await page.addScriptTag({ path: SCANNER });
  const raw = await page.evaluate(() =>
    (globalThis as unknown as { __rtlcheckScan: (m: string) => Promise<unknown> }).__rtlcheckScan("fixture-harness"),
  );
  const parsed = parseReportValue(raw);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  const f = parsed.report.custom.find((x) => x.ruleId === "PK-STYLE-001")!;
  expect(f.evidence.join(" ")).toMatch(/1 not assessed \(cross-origin/);
  expect(JSON.stringify(f)).not.toContain("margin-left: 3px");
});
