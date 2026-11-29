import type { Metadata } from "next";
import { MANUAL_REVIEW_ITEMS, RULE_LIST } from "@/lib/audit/registry";

export const metadata: Metadata = { title: "Rules" };

const BASIS = {
  wcag: "WCAG 2.2",
  "dnp-draft": "DNP-G.110 draft",
  heuristic: "Heuristic",
} as const;

export default function RulesPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Rules and references</h1>
        <p className="max-w-3xl text-sm text-muted">
          RTLCheck PK reports three kinds of requirement separately. <strong>WCAG 2.2</strong> success criteria come from the W3C
          Recommendation, checked mostly by axe-core. <strong>DNP-G.110</strong> items come from the Pakistan Digital Authority&apos;s
          Website Accessibility Standard v1.0, a <em>public-comment draft</em> at PILOT maturity dated 8 October 2026, scoped to
          Federal Government citizen-facing services (provincial services are encouraged to adopt it voluntarily). It is not enacted
          law and RTLCheck PK is not a conformity assessment under it. <strong>Heuristics</strong> are RTLCheck PK&apos;s own
          engineering checks.
        </p>
      </div>

      <section aria-labelledby="axe" className="space-y-2">
        <h2 id="axe" className="text-lg font-semibold">axe-core rules</h2>
        <p className="max-w-3xl text-sm text-muted">
          The extension runs axe-core with tags wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa and best-practice. Violations are shown
          as confirmed automated failures; &quot;incomplete&quot; results stay as manual review and are never counted as passes. Rule
          documentation is linked from each finding.
        </p>
      </section>

      <section aria-labelledby="custom" className="space-y-4">
        <h2 id="custom" className="text-lg font-semibold">RTLCheck PK custom rules</h2>
        {RULE_LIST.map((r) => (
          <article key={r.id} id={r.id} className="scroll-mt-20 rounded-lg border border-line bg-surface p-4">
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="font-semibold">{r.name}</h3>
              <span className="font-mono text-xs text-muted">{r.id}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {r.basis.map((b) => (
                <span key={b} className="rounded border border-line px-1.5 py-0.5 text-xs">
                  {BASIS[b]}
                </span>
              ))}
              <span className="rounded border border-line px-1.5 py-0.5 text-xs">confidence: {r.confidence}</span>
              {r.wcag.length > 0 && <span className="rounded border border-line px-1.5 py-0.5 font-mono text-xs">SC {r.wcag.join(", ")}</span>}
            </div>
            <dl className="mt-3 grid gap-2 text-sm md:grid-cols-[10rem_1fr]">
              <dt className="text-muted">Checks</dt>
              <dd>{r.description}</dd>
              <dt className="text-muted">Detection</dt>
              <dd>{r.detection}</dd>
              <dt className="text-muted">Remediation</dt>
              <dd>{r.remediation}</dd>
              <dt className="text-muted">Manual verification</dt>
              <dd>{r.manualVerification}</dd>
              <dt className="text-muted">Limitations</dt>
              <dd>{r.limitations}</dd>
              <dt className="text-muted">References</dt>
              <dd>
                <ul>
                  {r.references.map((ref) => (
                    <li key={ref.url}>
                      <a href={ref.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 underline">
                        {ref.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </dd>
            </dl>
          </article>
        ))}
      </section>

      <section aria-labelledby="manual" className="space-y-3">
        <h2 id="manual" className="text-lg font-semibold">Manual review checklist (included in every report)</h2>
        <ul className="space-y-2 text-sm">
          {MANUAL_REVIEW_ITEMS.map((m) => (
            <li key={m.id}>
              <span className="font-medium">{m.title}</span> — {m.description} <span className="text-muted">({m.basis})</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
