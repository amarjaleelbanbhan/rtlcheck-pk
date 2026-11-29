import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Dashboard E2E in local-only mode (no Firebase, no Gemini key), against a
 * production build. Imports real fixture-harness reports.
 */
const REPORT = join(__dirname, "../../fixtures/reports/wrong-direction.json");

async function importFile(page: Page, path: string, name = "report.json") {
  await page.goto("/dashboard");
  await page.getByLabel("Choose report file").setInputFiles({ name, mimeType: "application/json", buffer: readFileSync(path) });
}

async function expectNoSeriousA11y(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  (page as unknown as { __errors: string[] }).__errors = errors;
});

test.afterEach(async ({ page }) => {
  const errors = (page as unknown as { __errors: string[] }).__errors.filter(
    // Expected: the deliberate 503 from /api/explain when Gemini is not configured.
    (e) => !/503|Service Unavailable/.test(e),
  );
  expect(errors).toEqual([]);
});

test("landing page explains the product and links the extension download", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Urdu, English and right-to-left");
  await expect(page.getByText("not a certification").first()).toBeVisible();
  const res = await page.request.get("/downloads/rtlcheck-pk-extension.zip");
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(0, 2).toString()).toBe("PK");
  await expectNoSeriousA11y(page);
});

test("dashboard shows local-only mode and AI not configured", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByText("Local-only mode").first()).toBeVisible();
  await expect(page.getByText("Not configured — local-only mode")).toBeVisible();
  await expect(page.getByText("Not configured — built-in explanations only.")).toBeVisible();
  await expectNoSeriousA11y(page);
});

test("import a report, view findings, open a finding, AI falls back without key", async ({ page }) => {
  await importFile(page, REPORT, "wrong-direction.json");
  await expect(page).toHaveURL(/\/report\?id=/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("TEST FIXTURE", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Imported report · not re-scanned")).toBeVisible();
  const findingLink = page.getByRole("link", { name: /RTL language "ur" declared but document is LTR/ });
  await expect(findingLink).toBeVisible();
  await expectNoSeriousA11y(page);

  // Filter: only axe-core → this fixture has no axe violations
  await page.getByLabel("Source").selectOption("axe");
  await expect(page.getByText("No findings match these filters.")).toBeVisible();
  await page.getByLabel("Source").selectOption("all");

  await findingLink.click();
  await expect(page).toHaveURL(/\/report\/finding\?/);
  await expect(page.getByText("PK-RTL-001").first()).toBeVisible();
  await expect(page.getByText("Built-in explanation (no AI)")).toBeVisible();
  await expect(page.getByText("DNP-G.110 v1.0 draft requirement")).toBeVisible();
  await expectNoSeriousA11y(page);

  // Consent gate
  const save = page.getByRole("button", { name: "Save consent" });
  await expect(save).toBeDisabled();
  await page.getByLabel(/I understand and allow/).check();
  await save.click();
  await page.getByRole("button", { name: "Explain with Gemini" }).click();
  await expect(page.getByText(/Gemini is not configured on this server/)).toBeVisible();
});

test("export from report page produces the same validated report", async ({ page }) => {
  await importFile(page, REPORT);
  await expect(page).toHaveURL(/\/report\?id=/);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
  const exported = JSON.parse(readFileSync((await dl.path())!, "utf8"));
  const original = JSON.parse(readFileSync(REPORT, "utf8"));
  expect(exported).toEqual(original);
});

test("malformed JSON and invalid reports are rejected", async ({ page }) => {
  await page.goto("/dashboard");
  const input = page.getByLabel("Choose report file");
  await input.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{not json") });
  await expect(page.getByText("Import rejected: File is not valid JSON.")).toBeVisible();
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, hello: "<img src=x onerror=alert(1)>" })) });
  await expect(page.getByText("Import rejected: Report failed validation.")).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("oversized files are rejected before parsing", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByLabel("Choose report file").setInputFiles({
    name: "big.json",
    mimeType: "application/json",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 10, 0x20),
  });
  await expect(page.getByText(/the limit is 2 MB/)).toBeVisible();
});

test("imported text is rendered as text, never as HTML", async ({ page }) => {
  const r = JSON.parse(readFileSync(REPORT, "utf8"));
  r.reportId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  r.page.title = '<img src=x onerror="window.__xss=1">';
  r.custom[0].title = "<script>window.__xss=1</script>";
  await page.goto("/dashboard");
  await page.getByLabel("Choose report file").setInputFiles({ name: "xss.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(r)) });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText('<img src=x onerror="window.__xss=1">');
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});

test("test fixture loader, history listing and delete", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByLabel("Fixture", { exact: true }).selectOption("missing-lang");
  await page.getByRole("button", { name: "Load test fixture report" }).click();
  await expect(page).toHaveURL(/\/report\?id=/);
  await expect(page.getByRole("link", { name: "Images must have alternative text" })).toBeVisible();

  await page.goto("/history");
  await expect(page.getByRole("link", { name: "Fixture: missing language and names" })).toBeVisible();
  await page.getByLabel("Origin").selectOption("extension");
  await expect(page.getByText("No reports match these filters.")).toBeVisible();
  await page.getByLabel("Origin").selectOption("all");

  await page.getByRole("link", { name: "Fixture: missing language and names" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/history/);
  await expect(page.getByText("No reports yet. Import one above.")).toBeVisible();
});

test("settings: theme persists, consent can be revoked, local data wipe", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Dark").check();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expectNoSeriousA11y(page);
  await page.getByLabel("Light").check();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.getByText("Local-only mode: Firebase is not configured")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete all reports in this browser" }).click();
  await expect(page.getByText("All local reports deleted.")).toBeVisible();
});

test("dark theme: report and finding pages have no serious a11y violations", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Dark").check();
  await importFile(page, join(__dirname, "../../fixtures/reports/missing-lang.json"));
  await expect(page).toHaveURL(/\/report\?id=/);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expectNoSeriousA11y(page);
  await page.getByRole("link", { name: "Images must have alternative text" }).click();
  await expect(page.getByText("image-alt").first()).toBeVisible();
  await expectNoSeriousA11y(page);
});

test("rules page lists every custom rule and states DNP draft status", async ({ page }) => {
  await page.goto("/rules");
  for (const id of ["PK-LANG-001", "PK-LANG-002", "PK-RTL-001", "PK-RTL-002", "PK-MIXED-001", "PK-CONTENT-001", "PK-STYLE-001"]) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
  await expect(page.getByText(/public-comment draft/).first()).toBeVisible();
  await expectNoSeriousA11y(page);
});

test("keyboard: skip link moves focus to main", async ({ page }) => {
  await page.goto("/dashboard");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("mobile: no horizontal page overflow, menu works", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await importFile(page, REPORT);
  await expect(page).toHaveURL(/\/report\?id=/);
  for (const path of ["/", "/dashboard", "/rules", "/settings"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator("#mobile-nav").getByRole("link", { name: "History" }).click();
  await expect(page).toHaveURL(/\/history/);
});

test("API: explain endpoint refuses without configuration; status exposes no secrets", async ({ request }) => {
  const status = await request.get("/api/explain");
  expect(await status.json()).toEqual({ aiConfigured: false, model: null, authRequired: true, authConfigured: false });
  const res = await request.post("/api/explain", { data: { consent: true } });
  expect(res.status()).toBe(503);
  expect((await res.json()).error).toBe("ai_not_configured");
  const headers = status.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
});
