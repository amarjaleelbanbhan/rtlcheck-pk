import Link from "next/link";
import { RULE_LIST } from "@/lib/audit/registry";
import { btn } from "@/components/ui";

export default function Home() {
  return (
    <div className="space-y-14">
      <section className="grid gap-8 border-b border-line pb-12 md:grid-cols-[1.2fr_1fr] md:items-start">
        <div className="space-y-5">
          <p className="text-sm font-medium text-accent">Automated audit assistant · not a certification</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Accessibility checks for Urdu, English and right-to-left websites.
          </h1>
          <p className="max-w-xl text-muted">
            RTLCheck PK is a Chrome extension and dashboard for developers building bilingual sites in Pakistan. It runs
            axe-core&apos;s WCAG 2.2 checks on the page you have open, adds Urdu/RTL checks that general tools do not cover,
            and shows the evidence, the selector and the fix for every finding.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="/downloads/rtlcheck-pk-extension.zip" className={btn.primary} download>
              Download extension (.zip)
            </a>
            <Link href="/dashboard" className={btn.secondary}>
              Open dashboard
            </Link>
            <Link href="/dashboard#fixtures" className={btn.secondary}>
              Try a test fixture report
            </Link>
          </div>
        </div>
        <figure className="rounded-lg border border-line bg-surface p-4 font-mono text-xs leading-6" aria-label="Example finding layout">
          <figcaption className="mb-2 font-sans text-xs text-muted">Shape of a finding (from the wrong-direction test fixture)</figcaption>
          <div>
            <span className="text-serious">potential</span> · <span className="text-muted">PK-RTL-001</span>
          </div>
          <div className="font-sans text-sm font-medium">RTL language &quot;ur&quot; declared but document is LTR</div>
          <div className="text-muted">selector: html</div>
          <div className="text-muted">evidence: &lt;html lang=&quot;ur&quot; dir=&quot;(none)&quot;&gt;</div>
          <div>
            fix: <span className="text-accent">&lt;html lang=&quot;ur&quot; dir=&quot;rtl&quot;&gt;</span>
          </div>
          <div className="text-muted">ref: DNP-G.110 §7.1 (draft) · W3C i18n</div>
        </figure>
      </section>

      <section aria-labelledby="why" className="grid gap-8 md:grid-cols-3">
        <h2 id="why" className="text-xl font-semibold md:col-span-3">
          Why bilingual accessibility needs its own checks
        </h2>
        <div className="space-y-2">
          <h3 className="font-medium">Language metadata drives assistive tech</h3>
          <p className="text-sm text-muted">
            Screen readers pick a voice from <code className="font-mono">lang</code>. Urdu marked as English, or as Arabic,
            is read with the wrong pronunciation. WCAG 3.1.1 and 3.1.2 cover this.
          </p>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium">Direction is content, not styling</h3>
          <p className="text-sm text-muted">
            Urdu pages without <code className="font-mono">dir=&quot;rtl&quot;</code>, mixed Urdu/English strings without
            isolation, and left/right CSS that never flips all break reading order for everyone.
          </p>
        </div>
        <div className="space-y-2">
          <h3 className="font-medium">A national draft standard is coming</h3>
          <p className="text-sm text-muted">
            DNP-G.110 v1.0 (Pakistan Digital Authority, public-comment draft, Oct 2026) asks federal citizen services for
            co-equal Urdu and English, correct RTL metadata, and an automated test report as part of the evidence package.
          </p>
        </div>
      </section>

      <section aria-labelledby="workflow" className="space-y-4">
        <h2 id="workflow" className="text-xl font-semibold">
          Workflow
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Scan", "Open the page in Chrome, click the RTLCheck PK toolbar button, press Scan current page. The scan runs locally in that tab."],
            ["Export", "Export the validated JSON report from the popup. Nothing is uploaded by the extension."],
            ["Import & triage", "Import the file on the dashboard. Filter by severity, status and source; open a finding for evidence and fix."],
            ["Explain & share", "Optionally ask Gemini to explain a finding in English or Urdu (with consent), save to Firebase, print or export."],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-lg border border-line bg-surface p-4">
              <div className="mb-1 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</div>
              <div className="font-medium">{t}</div>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="install" className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <h2 id="install" className="text-xl font-semibold">
            Install the extension
          </h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>
              <a className="underline" href="/downloads/rtlcheck-pk-extension.zip" download>
                Download the ZIP
              </a>{" "}
              and extract it to a folder.
            </li>
            <li>
              Open <code className="font-mono">chrome://extensions</code> and turn on <strong>Developer mode</strong>.
            </li>
            <li>
              Click <strong>Load unpacked</strong> and choose the extracted folder (the one containing{" "}
              <code className="font-mono">manifest.json</code>).
            </li>
            <li>Pin RTLCheck PK, open any website, click the icon and press Scan current page.</li>
          </ol>
          <p className="text-sm text-muted">
            Permissions: <code className="font-mono">activeTab</code> and <code className="font-mono">scripting</code> only. The
            extension can read a tab only after you click it, and never reads form values, cookies or storage. Not
            published on the Chrome Web Store.
          </p>
        </div>
        <div className="space-y-3">
          <h2 className="text-xl font-semibold">What it checks</h2>
          <ul className="space-y-1 text-sm">
            <li>
              <strong>axe-core {`4.x`}</strong>: WCAG 2.0/2.1/2.2 A and AA rules plus best practices, results kept as axe reports
              them (violations vs. needs review).
            </li>
            {RULE_LIST.map((r) => (
              <li key={r.id}>
                <Link href={`/rules#${r.id}`} className="font-mono text-xs text-accent underline">
                  {r.id}
                </Link>{" "}
                {r.name}
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">
            Custom rules report <em>confirmed failure</em>, <em>potential issue</em>, <em>manual review</em>, <em>passed</em> or{" "}
            <em>not assessed</em>. Most Urdu/RTL checks are heuristics and say so.
          </p>
        </div>
      </section>
    </div>
  );
}
