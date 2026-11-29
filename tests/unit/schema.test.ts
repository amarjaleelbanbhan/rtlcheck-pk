import { describe, expect, it } from "vitest";
import type { Result } from "axe-core";
import { mapAxeResult, wcagFromTags } from "@/lib/audit/axe-map";
import { MAX_REPORT_BYTES } from "@/lib/audit/constants";
import { parseReportText, parseReportValue } from "@/lib/audit/migrate";
import { sanitizeHtmlSnippet, sanitizeUrl } from "@/lib/audit/sanitize";
import { isArabicScriptLang, isRtlLang, isValidLangTag } from "@/lib/audit/script";
import { makeTestReport } from "./report-factory";

describe("sanitizeUrl", () => {
  it("drops query, fragment and credentials", () => {
    expect(sanitizeUrl("https://user:pw@example.gov.pk/a/b?token=abc#frag")).toBe("https://example.gov.pk/a/b");
  });
  it("hides local file paths", () => {
    expect(sanitizeUrl("file:///home/me/secret/project/page.html")).toBe("file:///…/page.html");
  });
  it("handles junk", () => {
    expect(sanitizeUrl("not a url")).toBe("invalid-url");
    expect(sanitizeUrl("javascript:alert(1)")).toBe("javascript://");
  });
});

describe("sanitizeHtmlSnippet", () => {
  it("keeps the opening tag only and redacts sensitive attributes", () => {
    const out = sanitizeHtmlSnippet(
      '<input type="password" name="pw" value="hunter2" data-user="ali@example.com" csrf-token="xyz"><span>inner</span>',
    );
    expect(out).toContain('type="password"');
    expect(out).not.toContain("hunter2");
    expect(out).not.toContain("ali@example.com");
    expect(out).not.toContain("xyz");
    expect(out).not.toContain("inner");
  });
  it("strips URL queries", () => {
    expect(sanitizeHtmlSnippet('<a href="/reset?token=abc123">x</a>')).toBe('<a href="/reset">');
  });
});

describe("language helpers", () => {
  it("classifies tags", () => {
    expect(isRtlLang("ur-PK")).toBe(true);
    expect(isRtlLang("pa-Arab")).toBe(true);
    expect(isRtlLang("pa")).toBe(false);
    expect(isRtlLang("en")).toBe(false);
    expect(isArabicScriptLang("ur")).toBe(true);
    expect(isArabicScriptLang("ur-Latn")).toBe(false);
    expect(isValidLangTag("ur-PK")).toBe(true);
    expect(isValidLangTag("urdu_PK")).toBe(false);
  });
});

describe("axe mapping", () => {
  const fake = {
    id: "image-alt",
    impact: "critical",
    tags: ["cat.text-alternatives", "wcag2a", "wcag111", "wcag1410"],
    description: "Ensure <img> elements have alternative text",
    help: "Images must have alternative text",
    helpUrl: "https://dequeuniversity.com/rules/axe/4.14/image-alt",
    nodes: [
      {
        target: ["img"],
        html: '<img src="/logo.png?session=1">',
        failureSummary: "Fix any of the following: Element does not have an alt attribute",
        any: [],
        all: [],
        none: [],
      },
    ],
  } as unknown as Result;

  it("parses WCAG SC tags", () => {
    expect(wcagFromTags(["wcag2a", "wcag111", "wcag1410", "wcag22aa", "wcag258"])).toEqual(["1.1.1", "1.4.10", "2.5.8"]);
  });
  it("violations stay failures, incomplete stays manual (never pass)", () => {
    expect(mapAxeResult(fake, "failed").status).toBe("failed");
    const inc = mapAxeResult(fake, "manual");
    expect(inc.status).toBe("manual");
    expect(inc.manualVerification).toMatch(/neither a pass/);
  });
  it("sanitizes node html", () => {
    expect(mapAxeResult(fake, "failed").nodes[0].html).toBe('<img src="/logo.png">');
  });
});

describe("report import validation", () => {
  it("accepts a valid report", () => {
    const r = parseReportText(JSON.stringify(makeTestReport()));
    expect(r.ok).toBe(true);
  });
  it("rejects non-JSON", () => {
    const r = parseReportText("{nope");
    expect(r).toMatchObject({ ok: false, error: "File is not valid JSON." });
  });
  it("rejects non-object JSON", () => {
    expect(parseReportText("[1,2]").ok).toBe(false);
  });
  it("rejects oversized input before parsing", () => {
    const r = parseReportText(" ".repeat(MAX_REPORT_BYTES + 1));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/limit is 2 MB/);
  });
  it("rejects missing schemaVersion and future versions", () => {
    const base = makeTestReport() as Record<string, unknown>;
    expect(parseReportValue({ ...base, schemaVersion: undefined }).ok).toBe(false);
    const future = parseReportValue({ ...base, schemaVersion: 99 });
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.error).toMatch(/newer/);
  });
  it("rejects bad field types with useful issues", () => {
    const bad = { ...makeTestReport(), page: { url: 5 } };
    const r = parseReportValue(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues?.join("\n")).toMatch(/page/);
  });
  it("rejects non-https reference URLs (no javascript: links)", () => {
    const rep = makeTestReport();
    rep.custom[0].references = [{ label: "x", url: "javascript:alert(1)" }];
    expect(parseReportValue(rep).ok).toBe(false);
  });
  it("rejects invalid status values", () => {
    const rep = makeTestReport() as unknown as { custom: { status: string }[] };
    rep.custom[0].status = "compliant";
    expect(parseReportValue(rep).ok).toBe(false);
  });
});
