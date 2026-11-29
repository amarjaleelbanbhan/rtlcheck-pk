#!/usr/bin/env node
/**
 * Runs before `next build`:
 *  1. builds + zips the production extension and copies it to
 *     public/downloads/rtlcheck-pk-extension.zip;
 *  2. copies fixture-harness reports to public/test-fixtures/.
 * On Vercel the extension's "Open dashboard" button points at the
 * production domain (VERCEL_PROJECT_PRODUCTION_URL) unless
 * RTLCHECK_DASHBOARD_URL is set.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
if (!env.RTLCHECK_DASHBOARD_URL && env.VERCEL_PROJECT_PRODUCTION_URL) {
  env.RTLCHECK_DASHBOARD_URL = `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
}
execFileSync("node", [join(root, "scripts/build-extension.mjs")], { stdio: "inherit", env });
execFileSync("node", [join(root, "scripts/package-extension.mjs")], { stdio: "inherit", env });

const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
mkdirSync(join(root, "public/downloads"), { recursive: true });
copyFileSync(join(root, `dist/rtlcheck-pk-extension-v${version}.zip`), join(root, "public/downloads/rtlcheck-pk-extension.zip"));

const src = join(root, "fixtures/reports");
const dst = join(root, "public/test-fixtures");
mkdirSync(dst, { recursive: true });
for (const f of readdirSync(src).filter((f) => f.endsWith(".json"))) {
  const r = JSON.parse(readFileSync(join(src, f), "utf8"));
  if (r?.scan?.method !== "fixture-harness") throw new Error(`${f} is not a fixture-harness report`);
  copyFileSync(join(src, f), join(dst, f));
}
console.log("public/downloads and public/test-fixtures prepared");
