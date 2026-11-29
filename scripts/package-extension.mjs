#!/usr/bin/env node
/** Zip dist/extension into dist/rtlcheck-pk-extension-v<version>.zip (uses the system `zip` or Python). */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "dist", "extension");
if (!existsSync(join(src, "manifest.json"))) throw new Error("Run `npm run build:extension` first.");
const { version } = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8"));
const zip = join(root, "dist", `rtlcheck-pk-extension-v${version}.zip`);
rmSync(zip, { force: true });

try {
  execFileSync("zip", ["-qr", zip, "."], { cwd: src, stdio: "inherit" });
} catch {
  execFileSync("python3", ["-I", "-m", "zipfile", "-c", zip, ...readdir(src)], { cwd: src, stdio: "inherit" });
}
console.log(`Packaged ${zip}`);

function readdir(dir) {
  return execFileSync("ls", ["-A", dir]).toString().trim().split("\n");
}
