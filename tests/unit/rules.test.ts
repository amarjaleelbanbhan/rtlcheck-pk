import { describe, expect, it } from "vitest";
import { runCustomRules } from "@/lib/audit/rules";
import { findingSchema, type Finding } from "@/lib/audit/schema";
import { fixtureDoc, htmlDoc } from "./helpers";

function byRule(findings: Finding[], id: string) {
  return findings.filter((f) => f.ruleId === id);
}
function statusOf(findings: Finding[], id: string) {
  return byRule(findings, id).map((f) => f.status);
}

describe("custom rules on positive fixtures", () => {
  it("en-accessible.html produces no failed or potential findings", () => {
    const { findings } = runCustomRules(fixtureDoc("en-accessible.html"));
    const bad = findings.filter((f) => f.status === "failed" || f.status === "potential");
    expect(bad).toEqual([]);
    expect(statusOf(findings, "PK-LANG-001")).toEqual(["passed"]);
    expect(statusOf(findings, "PK-LANG-002")).toEqual(["passed"]);
    expect(statusOf(findings, "PK-RTL-001")).toEqual(["passed"]);
    expect(statusOf(findings, "PK-STYLE-001")).toEqual(["passed"]);
  });

  it("ur-accessible.html produces no failed or potential findings", () => {
    const { findings } = runCustomRules(fixtureDoc("ur-accessible.html"));
    const bad = findings.filter((f) => f.status === "failed" || f.status === "potential");
    expect(bad).toEqual([]);
    expect(statusOf(findings, "PK-RTL-001")).toEqual(["passed"]);
    expect(statusOf(findings, "PK-RTL-002")).toEqual(["passed"]);
    expect(statusOf(findings, "PK-LANG-002")).toEqual(["passed"]);
    // English runs are isolated in <bdi>/<span dir>, so no mixed-text flags.
    expect(statusOf(findings, "PK-MIXED-001")).not.toContain("manual");
  });

  it("every finding validates against the report schema", () => {
    for (const name of [
      "en-accessible.html",
      "ur-accessible.html",
      "missing-lang.html",
      "wrong-direction.html",
      "mixed-script.html",
      "physical-css.html",
    ]) {
      const { findings } = runCustomRules(fixtureDoc(name));
      for (const f of findings) expect(findingSchema.safeParse(f).success, `${name} ${f.ruleId}`).toBe(true);
    }
  });
});

describe("PK-LANG-001 document language", () => {
  it("fails when lang is missing", () => {
    const { findings } = runCustomRules(fixtureDoc("missing-lang.html"));
    const [f] = byRule(findings, "PK-LANG-001");
    expect(f.status).toBe("failed");
    expect(f.wcag).toEqual(["3.1.1"]);
  });
  it("fails when lang is empty", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang=""><body><p>x</p></body></html>'));
    expect(statusOf(findings, "PK-LANG-001")).toEqual(["failed"]);
  });
  it("fails on a syntactically invalid tag", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang="urdu_PK!"><body><p>x</p></body></html>'));
    expect(byRule(findings, "PK-LANG-001")[0].title).toMatch(/not valid/);
  });
  it("passes ur-PK", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang="ur-PK" dir="rtl"><body><p>اردو</p></body></html>'));
    expect(statusOf(findings, "PK-LANG-001")).toEqual(["passed"]);
  });
});

describe("PK-LANG-002 language option", () => {
  it("needs manual review when no Urdu option exists on an English page", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang="en"><body><a href="/x">Home</a></body></html>'));
    const [f] = byRule(findings, "PK-LANG-002");
    expect(f.status).toBe("manual");
    expect(f.title).toMatch(/Urdu/);
  });
  it("finds an English option on an Urdu page via link text", () => {
    const { findings } = runCustomRules(
      htmlDoc('<html lang="ur" dir="rtl"><body><button>English</button></body></html>'),
    );
    expect(statusOf(findings, "PK-LANG-002")).toEqual(["passed"]);
  });
});

describe("PK-RTL-001 document direction", () => {
  it("flags Urdu page without RTL direction", () => {
    const { findings } = runCustomRules(fixtureDoc("wrong-direction.html"));
    const [f] = byRule(findings, "PK-RTL-001");
    expect(f.status).toBe("potential");
    expect(f.title).toMatch(/RTL language "ur"/);
  });
  it("flags English page forced to RTL", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang="en" dir="rtl"><body><p>Hello</p></body></html>'));
    expect(byRule(findings, "PK-RTL-001")[0].title).toMatch(/LTR language "en"/);
  });
  it("fails on invalid dir value", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang="ur" dir="right"><body><p>اردو</p></body></html>'));
    expect(statusOf(findings, "PK-RTL-001")).toEqual(["failed"]);
  });
  it("asks for manual review on dir=auto", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang="ur" dir="auto"><body><p>اردو</p></body></html>'));
    expect(statusOf(findings, "PK-RTL-001")).toEqual(["manual"]);
  });
  it("is not assessed without a document language", () => {
    const { findings } = runCustomRules(fixtureDoc("missing-lang.html"));
    expect(statusOf(findings, "PK-RTL-001")).toEqual(["not_assessed"]);
  });
  it("does not treat dir=rtl alone as proof: lang=en + rtl is still flagged", () => {
    const { findings } = runCustomRules(htmlDoc('<html lang="en" dir="rtl"><body><p>اردو متن</p></body></html>'));
    expect(statusOf(findings, "PK-RTL-001")).toEqual(["potential"]);
  });
});

describe("PK-RTL-002 Arabic-script direction", () => {
  it("flags Arabic-script blocks resolving to LTR", () => {
    const { findings } = runCustomRules(fixtureDoc("wrong-direction.html"));
    const [f] = byRule(findings, "PK-RTL-002");
    expect(f.status).toBe("potential");
    expect(f.nodeCount).toBeGreaterThanOrEqual(2);
  });
  it("is not assessed on a page without Arabic-script text", () => {
    const { findings } = runCustomRules(fixtureDoc("missing-lang.html"));
    expect(statusOf(findings, "PK-RTL-002")).toEqual(["not_assessed"]);
  });
  it("does not flag a single Urdu word inside an English sentence", () => {
    const { findings } = runCustomRules(
      htmlDoc('<html lang="en"><body><p>The word <span lang="ur">شکریہ</span> means thanks.</p></body></html>'),
    );
    expect(statusOf(findings, "PK-RTL-002")).not.toContain("potential");
  });
  it("flags a multi-word Urdu sentence marked lang=ur but LTR", () => {
    const { findings } = runCustomRules(
      htmlDoc('<html lang="en"><body><p lang="ur">آپ کا شکریہ</p></body></html>'),
    );
    expect(statusOf(findings, "PK-RTL-002")).toEqual(["potential"]);
  });
});

describe("PK-MIXED-001 mixed-direction text", () => {
  it("flags un-isolated Latin run inside Urdu text", () => {
    const { findings } = runCustomRules(fixtureDoc("mixed-script.html"));
    const [f] = byRule(findings, "PK-MIXED-001");
    expect(f.status).toBe("manual");
    expect(f.nodes.map((n) => n.selector)).toContain("#mixed");
  });
  it("accepts text using Unicode isolates", () => {
    const { findings } = runCustomRules(
      htmlDoc('<html lang="ur" dir="rtl"><body><p>اپنا ⁦NADRA⁩ نمبر لکھیں</p></body></html>'),
    );
    expect(statusOf(findings, "PK-MIXED-001")).toEqual(["passed"]);
  });
});

describe("PK-CONTENT-001 language metadata consistency", () => {
  it("flags unmarked Urdu passage on an English page", () => {
    const { findings } = runCustomRules(fixtureDoc("mixed-script.html"));
    const f = byRule(findings, "PK-CONTENT-001").find((x) => x.title.includes("Arabic-script passage"));
    expect(f?.status).toBe("potential");
    expect(f?.nodes.map((n) => n.selector)).toContain("#unmarked-urdu");
    expect(f?.wcag).toEqual(["3.1.2"]);
  });
  it("flags English sentence inside lang=ur", () => {
    const { findings } = runCustomRules(fixtureDoc("mixed-script.html"));
    const f = byRule(findings, "PK-CONTENT-001").find((x) => x.title.includes("Latin-script passage"));
    expect(f?.nodes.map((n) => n.selector)).toContain("#ur-with-english");
  });
  it("flags Urdu-indicative letters under lang=ar but never as a confirmed failure", () => {
    const { findings } = runCustomRules(fixtureDoc("wrong-direction.html"));
    const f = byRule(findings, "PK-CONTENT-001").find((x) => x.title.includes('lang="ar"'));
    expect(f?.status).toBe("potential");
    expect(byRule(findings, "PK-CONTENT-001").some((x) => x.status === "failed")).toBe(false);
  });
  it("does not call Arabic text Urdu: plain Arabic under lang=ar passes", () => {
    const { findings } = runCustomRules(
      htmlDoc('<html lang="ar" dir="rtl"><body><p>مرحبا بكم في الموقع الرسمي</p></body></html>'),
    );
    expect(statusOf(findings, "PK-CONTENT-001")).toEqual(["passed"]);
  });
});

describe("PK-STYLE-001 physical CSS", () => {
  it("flags asymmetric physical declarations, skips symmetric and RTL-aware rules", () => {
    const { findings } = runCustomRules(fixtureDoc("physical-css.html"));
    const [f] = byRule(findings, "PK-STYLE-001");
    expect(f.status).toBe("potential");
    const text = f.nodes.map((n) => `${n.selector} ${n.summary}`).join("\n");
    expect(text).toMatch(/\.card .*margin-left: 2rem/);
    expect(text).toMatch(/text-align: left/);
    expect(text).toMatch(/\.icon .*float: right/);
    expect(text).toMatch(/style attribute: padding-left: 12px/);
    expect(text).not.toMatch(/\.centered/);
    expect(text).not.toMatch(/card-rtl/);
  });
  it("is not assessed on a purely LTR page", () => {
    const { findings } = runCustomRules(fixtureDoc("missing-lang.html"));
    expect(statusOf(findings, "PK-STYLE-001")).toEqual(["not_assessed"]);
  });
  it("passes an RTL page that uses logical properties", () => {
    const { findings } = runCustomRules(fixtureDoc("ur-accessible.html"));
    expect(statusOf(findings, "PK-STYLE-001")).toEqual(["passed"]);
  });
});

describe("privacy", () => {
  it("never reads form field values or textarea content", () => {
    const doc = htmlDoc(
      '<html lang="en"><body><input value="سری پاسورڈ secret"><textarea>اردو خفیہ متن secret</textarea><p>Hello world</p></body></html>',
    );
    const json = JSON.stringify(runCustomRules(doc).findings);
    expect(json).not.toMatch(/secret|پاسورڈ|خفیہ/);
  });
});
