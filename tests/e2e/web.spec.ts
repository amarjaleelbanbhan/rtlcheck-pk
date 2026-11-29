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
    // Expected: deliberate error responses (mocked Gemini failures) logged by Chromium as resource errors.
    (e) => !/^Failed to load resource: the server responded with a status of (400|429)\b/.test(e),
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
  await expect(page.getByText("No key. Add your own Gemini key in Settings to enable AI explanations.")).toBeVisible();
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

  // No personal key → clear instruction, no AI request possible
  await expect(page.getByText("Add your own Gemini API key in Settings to enable AI explanations.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Explain with Gemini" })).toHaveCount(0);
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

test("API: BYOK routes refuse without a personal key; status exposes no secrets", async ({ request }) => {
  const status = await request.get("/api/explain");
  expect(await status.json()).toEqual({ byok: true, model: "gemini-3.5-flash-lite", authRequired: false });
  expect(status.headers()["cache-control"]).toContain("no-store");
  const res = await request.post("/api/explain", { data: { consent: true } });
  expect(res.status()).toBe(400);
  expect(await res.json()).toEqual({ error: "missing_api_key", message: "Add your own Gemini API key in Settings to enable AI explanations." });
  const bad = await request.post("/api/gemini/test", { data: {}, headers: { "x-gemini-api-key": "nope" } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toBe("invalid_api_key");
  const headers = status.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
});

// ---------------------------------------------------------------- BYOK UI
// Fake, obviously-test keys. Gemini is mocked at the network boundary.
const KEY_1 = "TEST-KEY-E2E-111111111111111111111111111";
const KEY_2 = "TEST-KEY-E2E-222222222222222222222222222";
const VALID_EXPLANATION = {
  explanation: {
    summary: "Mocked: declares Urdu but renders LTR.",
    summaryUrdu: "یہ ایک فرضی وضاحت ہے۔",
    whyItMatters: "Reading order breaks.",
    remediationSteps: ['Add dir="rtl" to <html>.'],
    codeExample: { language: "html", before: null, after: '<html lang="ur" dir="rtl">' },
    manualChecks: ["Check punctuation."],
  },
  model: "gemini-3.5-flash-lite",
};

async function saveKey(page: Page, key: string) {
  await page.goto("/settings");
  await page.getByRole("textbox", { name: /Gemini API key/ }).fill(key);
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByTestId("key-status")).toContainText(key.slice(-4));
}

test("BYOK settings: masked input, show/hide, save, survives reload, test connection, replace, remove", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("link", { name: /Get a key in Google AI Studio/ })).toHaveAttribute("href", "https://aistudio.google.com/apikey");
  await expect(page.getByText("gemini-3.5-flash-lite")).toBeVisible();
  const input = page.getByRole("textbox", { name: /Gemini API key/ });
  await expect(input).toHaveAttribute("type", "password");
  await input.fill(KEY_1);
  await page.getByRole("button", { name: "Show key" }).click();
  await expect(input).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide key" }).click();
  await expect(input).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Save key" }).click();
  const status = page.getByTestId("key-status");
  await expect(status).toHaveText("••••••••1111 (this session)");
  await expect(page.locator("body")).not.toContainText(KEY_1);
  await expectNoSeriousA11y(page);

  // sessionStorage only
  const storage = await page.evaluate(() => ({ session: { ...sessionStorage }, local: { ...localStorage } }));
  expect(Object.values(storage.session)).toContain(KEY_1);
  expect(JSON.stringify(storage.local)).not.toContain(KEY_1);

  await page.reload();
  await expect(status).toHaveText("••••••••1111 (this session)");

  // Test connection: success (mocked Google acceptance) — key in header, not URL
  const seen: { url: string; header: string | undefined }[] = [];
  await page.route("**/api/gemini/test", async (route) => {
    seen.push({ url: route.request().url(), header: route.request().headers()["x-gemini-api-key"] });
    await route.fulfill({ json: { ok: true, model: "gemini-3.5-flash-lite" } });
  });
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByTestId("connection-status")).toContainText("Connected: Google accepted the key");
  expect(seen).toHaveLength(1);
  expect(seen[0].header).toBe(KEY_1);
  expect(seen[0].url).not.toContain(KEY_1);

  // Test connection: invalid key error is shown
  await page.unroute("**/api/gemini/test");
  await page.route("**/api/gemini/test", (route) =>
    route.fulfill({ status: 400, json: { error: "invalid_api_key", message: "Google rejected this API key." } }),
  );
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByTestId("connection-status")).toContainText("Failed: Google rejected this API key.");

  // Replace
  await page.getByRole("button", { name: "Replace key" }).click();
  await page.getByRole("textbox", { name: "New Gemini API key" }).fill(KEY_2);
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(status).toHaveText("••••••••2222 (this session)");

  // Remove
  await page.getByRole("button", { name: "Remove key" }).click();
  await expect(status).toHaveText("not set");
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});

test("BYOK: key does not outlive the browser session", async ({ browser }) => {
  const ctx1 = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const p1 = await ctx1.newPage();
  await saveKey(p1, KEY_1);
  await ctx1.close();
  const ctx2 = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const p2 = await ctx2.newPage();
  await p2.goto("/settings");
  await expect(p2.getByTestId("key-status")).toHaveText("not set");
  await ctx2.close();
});

test("BYOK explain: sends this user's key, renders validated output; failure keeps report usable", async ({ page }) => {
  await saveKey(page, KEY_2);
  await importFile(page, REPORT);
  await expect(page).toHaveURL(/\/report\?id=/);
  await page.getByRole("link", { name: /RTL language "ur" declared but document is LTR/ }).click();
  await page.getByLabel(/I understand and allow/).check();
  await page.getByRole("button", { name: "Save consent" }).click();

  const sent: { header?: string; url: string; body: string }[] = [];
  await page.route("**/api/explain", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent.push({ header: route.request().headers()["x-gemini-api-key"], url: route.request().url(), body: route.request().postData() ?? "" });
    await route.fulfill({ json: VALID_EXPLANATION });
  });
  await page.getByLabel("Language").selectOption("ur");
  await page.getByRole("button", { name: "Explain with Gemini" }).click();
  await expect(page.getByText("Mocked: declares Urdu but renders LTR.")).toBeVisible();
  await expect(page.locator('[lang="ur"][dir="rtl"]', { hasText: "فرضی" })).toBeVisible();
  expect(sent[0].header).toBe(KEY_2);
  expect(sent[0].url).not.toContain(KEY_2);
  expect(sent[0].body).not.toContain(KEY_2);
  expect(JSON.parse(sent[0].body).language).toBe("ur");
  // Deterministic status is unchanged by AI
  await expect(page.getByText("Potential issue").first()).toBeVisible();

  // Gemini failure: message shown, built-in explanation and report still work
  await page.unroute("**/api/explain");
  await page.route("**/api/explain", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 429, json: { error: "quota_exceeded", message: "Your Gemini quota is exhausted for now." } })
      : route.continue(),
  );
  await page.getByRole("button", { name: "Explain with Gemini" }).click();
  await expect(page.getByText(/Your Gemini quota is exhausted for now\./)).toBeVisible();
  await expect(page.getByText("Built-in explanation (no AI)")).toBeVisible();
  await page.getByRole("link", { name: /ٹیسٹ صفحہ: غلط سمت/ }).click(); // back to report
  await expect(page).toHaveURL(/\/report\?id=/);

  // Export never contains the key
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
  expect(readFileSync((await dl.path())!, "utf8")).not.toContain(KEY_2);
  // Nor does local report storage
  const idb = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const r = indexedDB.open("rtlcheck-pk", 1);
        r.onsuccess = () => {
          const q = r.result.transaction("reports").objectStore("reports").getAll();
          q.onsuccess = () => resolve(JSON.stringify(q.result));
        };
      }),
  );
  expect(idb).not.toContain(KEY_2);
});
