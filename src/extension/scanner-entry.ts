/**
 * Injected into the active tab (isolated world) by the popup via
 * chrome.scripting.executeScript, only after the user clicks "Scan".
 * Exposes one function on the isolated world's global object; page scripts
 * cannot see it.
 */
import axe from "axe-core";
import { runScan } from "@/lib/audit/scan";
import type { Report, ScanMethod } from "@/lib/audit/schema";

declare global {
  // eslint-disable-next-line no-var
  var __rtlcheckScan: ((method?: ScanMethod) => Promise<Report>) | undefined;
}

if (!globalThis.__rtlcheckScan) {
  globalThis.__rtlcheckScan = (method: ScanMethod = "extension") =>
    runScan({ axe, doc: document, method });
}
