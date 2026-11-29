#!/usr/bin/env node
/**
 * Build the Chrome MV3 extension into dist/extension/.
 *
 *   node scripts/build-extension.mjs            production build
 *   node scripts/build-extension.mjs --test     adds host permission for
 *                                               http://127.0.0.1/* so the
 *                                               automated Playwright test can
 *                                               inject without a toolbar click
 *
 * RTLCHECK_DASHBOARD_URL sets the "Open dashboard" target
 * (default http://localhost:3000).
 */
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const testMode = process.argv.includes("--test");
const out = join(root, "dist", testMode ? "extension-test" : "extension");
const dashboard = (process.env.RTLCHECK_DASHBOARD_URL || "http://localhost:3000").replace(/\/+$/, "");
if (!/^https?:\/\/[^\s"'<>]+$/.test(dashboard)) throw new Error(`Invalid RTLCHECK_DASHBOARD_URL: ${dashboard}`);

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const constants = readFileSync(join(root, "src/lib/audit/constants.ts"), "utf8");
const scannerVersion = /SCANNER_VERSION = "([^"]+)"/.exec(constants)?.[1];
if (scannerVersion !== pkg.version) {
  throw new Error(`SCANNER_VERSION (${scannerVersion}) must equal package.json version (${pkg.version})`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const common = {
  bundle: true,
  format: "iife",
  target: "chrome120",
  minify: !testMode,
  legalComments: "external",
  charset: "ascii",
  tsconfig: join(root, "tsconfig.json"),
  logLevel: "warning",
};
await build({ ...common, entryPoints: [join(root, "src/extension/scanner-entry.ts")], outfile: join(out, "scanner.js") });
await build({
  ...common,
  entryPoints: [join(root, "src/extension/popup.ts")],
  outfile: join(out, "popup.js"),
  define: { __DASHBOARD_URL__: JSON.stringify(dashboard) },
});

// Chrome refuses injected files containing Unicode noncharacters (U+FFFF in a
// regex range) with "isn't UTF-8 encoded". esbuild's charset:"ascii" does not
// escape inside regex literals, so escape every remaining non-ASCII UTF-16
// unit as \uXXXX. Valid in strings, regexes, templates, identifiers, comments.
for (const f of ["scanner.js", "popup.js"]) {
  const p = join(out, f);
  const src = readFileSync(p, "utf8");
  let escaped = "";
  for (let i = 0; i < src.length; i++) {
    const c = src.charCodeAt(i);
    escaped += c > 0x7e ? `\\u${c.toString(16).padStart(4, "0")}` : src[i];
  }
  writeFileSync(p, escaped);
}

cpSync(join(root, "extension/static"), out, { recursive: true });

if (testMode) writeFileSync(join(out, "test-sw.js"), "// test build only\n");

const manifest = {
  manifest_version: 3,
  name: testMode ? "RTLCheck PK (test build)" : "RTLCheck PK",
  version: pkg.version,
  description: "Bilingual (Urdu/English) and RTL accessibility audit of the current page using axe-core plus Urdu/RTL checks.",
  action: { default_popup: "popup.html", default_title: "RTLCheck PK: scan this page" },
  icons: { 16: "icon-16.png", 32: "icon-32.png", 48: "icon-48.png", 128: "icon-128.png" },
  // activeTab: access to the current tab only after the user clicks the toolbar button.
  // scripting: inject the bundled scanner into that tab.
  permissions: ["activeTab", "scripting"],
  // Test build only: host permission for the local fixture server, plus an empty
  // service worker so Playwright can discover the extension ID.
  ...(testMode ? { host_permissions: ["http://127.0.0.1/*"], background: { service_worker: "test-sw.js" } } : {}),
  content_security_policy: {
    extension_pages: "script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
  },
  minimum_chrome_version: "120",
};
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Built ${testMode ? "TEST " : ""}extension v${pkg.version} -> ${out} (dashboard: ${dashboard})`);
