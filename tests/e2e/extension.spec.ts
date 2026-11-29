import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseReportText } from "../../src/lib/audit/migrate";

/**
 * Loads the unpacked TEST build of the extension in Chromium and drives the
 * real popup UI. Difference from production: the test build adds host
 * permission for http://127.0.0.1/* because Playwright cannot click the
 * toolbar button that grants activeTab. Everything else is the same code.
 */
const EXT = join(__dirname, "../../dist/extension-test");
let context: BrowserContext;
let extensionId: string;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "rtlcheck-ext-")), {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    acceptDownloads: true,
  });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent("serviceworker");
  extensionId = new URL(sw.url()).host;
});

test.afterAll(async () => {
  await context?.close();
});

test("manifest requests only activeTab + scripting (production build)", () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, "../../dist/extension/manifest.json"), "utf8"));
  expect(manifest.manifest_version).toBe(3);
  expect(manifest.permissions).toEqual(["activeTab", "scripting"]);
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.background).toBeUndefined();
  expect(manifest.content_scripts).toBeUndefined();
});

test("popup scans a fixture tab, renders findings and exports valid JSON", async () => {
  const target = await context.newPage();
  await target.goto("http://127.0.0.1:4173/missing-lang.html");
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const tabId = await popup.evaluate(async () => {
    const tabs = await chrome.tabs.query({});
    return tabs.find((t) => t.url?.includes("missing-lang.html"))?.id;
  });
  expect(tabId).toBeTruthy();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
  await expect(popup.locator("#target")).toContainText("missing-lang.html");

  await popup.getByRole("button", { name: "Scan current page" }).click();
  await expect(popup.locator("#status")).toContainText("Scan finished", { timeout: 30_000 });
  await expect(popup.locator("#groups")).toContainText("image-alt");
  await expect(popup.locator("#groups")).toContainText("PK-LANG-001");

  const [download] = await Promise.all([
    popup.waitForEvent("download"),
    popup.getByRole("button", { name: "Export JSON" }).click(),
  ]);
  const path = await download.path();
  const parsed = parseReportText(readFileSync(path!, "utf8"));
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(parsed.report.scan.method).toBe("extension");
    expect(parsed.report.axe.violations.map((v) => v.ruleId)).toContain("image-alt");
  }
  expect(download.suggestedFilename()).toMatch(/^rtlcheck-127\.0\.0\.1-.*\.json$/);
});

test("popup reports pages Chrome forbids scanning", async () => {
  const target = await context.newPage();
  await target.goto("chrome://version");
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  // chrome:// URLs are hidden from the extension (no "tabs" permission), so
  // pick the most recently opened tab other than the popup itself.
  const tabId = await popup.evaluate(async () => {
    const self = await (chrome.tabs as unknown as { getCurrent(): Promise<{ id: number }> }).getCurrent();
    const tabs = await chrome.tabs.query({});
    return tabs.filter((t) => t.id !== self.id).pop()?.id;
  });
  expect(tabId).toBeTruthy();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
  await popup.getByRole("button", { name: "Scan current page" }).click();
  await expect(popup.locator("#status")).toHaveClass(/error/);
  await expect(popup.locator("#status")).toContainText("cannot be scanned");
});
