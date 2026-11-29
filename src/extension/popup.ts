/**
 * RTLCheck PK extension popup.
 * DOM is built with createElement/textContent only: report content is page
 * derived and must never be parsed as HTML.
 */
import { parseReportValue } from "@/lib/audit/migrate";
import type { Finding, Report } from "@/lib/audit/schema";
import { STATUS_LABEL, SEVERITY_ORDER, summarize } from "@/lib/audit/summary";

declare const __DASHBOARD_URL__: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $("status");
const scanBtn = $<HTMLButtonElement>("scan");
let tabId: number | null = null;
let report: Report | null = null;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<{ className: string; text: string; href: string }> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.className) node.className = props.className;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.href && node instanceof HTMLAnchorElement) {
    node.href = props.href;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
  }
  for (const c of children) node.append(c);
  return node;
}

function setStatus(msg: string, error = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle("error", error);
}

async function resolveTab() {
  $("version").textContent = `v${chrome.runtime.getManifest().version}`;
  // ?tabId= is used by the automated extension test, which opens the popup
  // as a tab. The popup page is not web-accessible, so pages cannot open it.
  const param = new URLSearchParams(location.search).get("tabId");
  const tab = param ? await chrome.tabs.get(Number(param)) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!tab?.id) {
    $("target").textContent = "No active tab found.";
    scanBtn.disabled = true;
    return;
  }
  tabId = tab.id;
  $("target").textContent = tab.url ? `Target: ${tab.title ?? ""} — ${tab.url.replace(/[?#].*$/, "")}` : "Target: active tab";
}

async function scan() {
  if (tabId === null) return;
  scanBtn.disabled = true;
  setStatus("Scanning… (axe-core + RTLCheck PK rules)");
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["scanner.js"] });
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => (globalThis as unknown as { __rtlcheckScan: () => Promise<unknown> }).__rtlcheckScan(),
    });
    const parsed = parseReportValue(res?.result);
    if (!parsed.ok) throw new Error(`Scanner returned an invalid report: ${parsed.error} ${parsed.issues?.join("; ") ?? ""}`);
    report = parsed.report;
    render(report);
    setStatus(`Scan finished in ${report.scan.durationMs} ms.`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setStatus(
      /Cannot access|cannot be scripted|chrome:\/\/|extensions gallery|file:/.test(msg)
        ? `This page cannot be scanned: ${msg}. Browser pages (chrome://, Web Store) are blocked by Chrome; file:// pages need "Allow access to file URLs" in the extension settings.`
        : `Scan failed: ${msg}`,
      true,
    );
  } finally {
    scanBtn.disabled = false;
  }
}

function render(r: Report) {
  const s = summarize(r);
  const summary = $("summary");
  summary.replaceChildren(
    ...[
      ["axe violations", s.axeViolations],
      ["axe needs review", s.axeNeedsReview],
      ["PK potential", s.custom.potential + s.custom.failed],
      ["PK manual", s.custom.manual],
    ].map(([k, v]) => el("div", {}, [el("dt", { text: String(k) }), el("dd", { text: String(v) })])),
  );

  const groups = $("groups");
  groups.replaceChildren();
  const sortFindings = (list: Finding[]) =>
    [...list].sort((a, b) => (SEVERITY_ORDER[a.severity ?? "minor"] ?? 9) - (SEVERITY_ORDER[b.severity ?? "minor"] ?? 9));

  const sections: [string, Finding[]][] = [
    ["axe-core violations (WCAG / best practice)", r.axe.violations],
    ["RTLCheck PK: Urdu / RTL findings", r.custom.filter((f) => f.status !== "passed" && f.status !== "not_assessed")],
    ["axe-core needs review", r.axe.incomplete],
    ["RTLCheck PK: passed / not assessed", r.custom.filter((f) => f.status === "passed" || f.status === "not_assessed")],
  ];
  for (const [title, list] of sections) {
    groups.append(el("h3", { text: `${title} (${list.length})` }));
    if (!list.length) groups.append(el("p", { className: "muted", text: "None." }));
    for (const f of sortFindings(list)) groups.append(findingEl(f));
  }
  $("results").hidden = false;
}

function findingEl(f: Finding) {
  const head = el("summary", {}, [
    el("span", { className: `sev ${f.severity ?? ""}`, text: f.severity ?? "—" }),
    el("span", { text: f.title }),
  ]);
  const body = el("div", { className: "body" }, [
    el("p", {}, [el("span", { className: "rule", text: f.ruleId }), " ", el("span", { className: "st", text: STATUS_LABEL[f.status] })]),
    el("p", { text: f.description }),
  ]);
  if (f.wcag.length) body.append(el("p", { text: `WCAG ${f.wcag.join(", ")}` }));
  if (f.nodes.length) {
    body.append(el("p", { text: `Affected (${f.nodeCount}):` }));
    body.append(
      el(
        "ul",
        {},
        f.nodes.slice(0, 8).map((n) => el("li", {}, [el("span", { className: "sel", text: n.selector }), n.summary ? el("div", { className: "muted", text: n.summary }) : ""])),
      ),
    );
  }
  for (const e of f.evidence.slice(0, 3)) body.append(el("p", { className: "muted", text: e }));
  body.append(el("p", { text: `Fix: ${f.remediation}` }));
  for (const ref of f.references.slice(0, 3)) body.append(el("p", {}, [el("a", { href: ref.url, text: ref.label })]));
  return el("details", {}, [head, body]);
}

function reportJson() {
  return report ? JSON.stringify(report, null, 2) : "";
}

function exportJson() {
  if (!report) return;
  const host = (() => {
    try {
      return new URL(report.page.url).hostname.replace(/[^a-z0-9.-]/gi, "_") || "page";
    } catch {
      return "page";
    }
  })();
  const blob = new Blob([reportJson()], { type: "application/json" });
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = `rtlcheck-${host}-${report.scan.startedAt.slice(0, 19).replace(/[:T]/g, "-")}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  setStatus("Report exported. Import it on the dashboard.");
}

async function copyJson() {
  if (!report) return;
  try {
    await navigator.clipboard.writeText(reportJson());
    setStatus("Report JSON copied. Paste it into the dashboard import box.");
  } catch {
    setStatus("Clipboard not available. Use Export JSON instead.", true);
  }
}

scanBtn.addEventListener("click", scan);
$("export").addEventListener("click", exportJson);
$("copy").addEventListener("click", copyJson);
$("dashboard").addEventListener("click", () => chrome.tabs.create({ url: `${__DASHBOARD_URL__}/dashboard` }));
resolveTab().catch((e) => setStatus(`Could not read active tab: ${e instanceof Error ? e.message : e}`, true));
