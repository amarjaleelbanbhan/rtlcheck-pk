# Research and differentiation

Accessed 29 November 2026. Facts below come from the sources listed. Anything not
read directly from a primary source is marked as such.

## 1. DNP-G.110: Pakistan Website Accessibility Standard

**Source:** official PDF `https://standards.dnp.gov.pk/assets/DNP-G.110_STD_v1.0.pdf` (22 pages)
and the HTML page `https://standards.dnp.gov.pk/DNP-G-110`.

> Note: the server sends an incomplete TLS certificate chain (no intermediate). We fetched
> the GoGetSSL intermediate from the certificate's AIA URL and verified the chain with it.
> We did not disable TLS verification.

### Status

| Field | Value (from the document control table) |
|---|---|
| Title | Website Accessibility Standard (WCAG 2.2 Level AA) |
| Reference | DNP-G.110 STD |
| Status | **Public Comment Draft** |
| Maturity | **PILOT** |
| Version / date | 1.0, 8 October 2026 |
| Publisher | Pakistan Digital Authority (PDA), Citizen Experience Division |
| Approval | "To be approved by PDA Standards Board" |
| Gazette reference | N/A |

It is **not** enacted law and **not** final. RTLCheck PK never describes it otherwise.

### Scope (§1)

Applies to Federal Government ministries, divisions, departments, attached bodies,
subordinate offices, vendors, contractors and technology partners responsible for
citizen-facing digital services: websites, web apps, portals, mobile apps, SMS/USSD,
citizen-facing APIs, documents, forms and embedded third-party content. It does **not**
apply to provincial government services, which are "encouraged to adopt it voluntarily".
Private-sector sites are out of scope.

### Requirements relevant to this tool

| Clause | Requirement (paraphrased) | RTLCheck PK |
|---|---|---|
| §6 | WCAG 2.2 Level AA success criteria apply | axe-core run (automatable subset only) |
| §7.1 | Urdu and English offered as co-equal options for general-public services | PK-LANG-002 (heuristic) + manual item |
| §7.1 | Neither version may omit information, functions, warnings, errors or legal notices | Manual review only (cannot be automated) |
| §7.1 | Language selection at entry point, persistent across session | PK-LANG-002 detects a switch; persistence is manual |
| §7.1 | Urdu text uses correct language and direction metadata and renders correctly in RTL | PK-LANG-001, PK-RTL-001/002, PK-CONTENT-001 |
| §7.1 | Custom components tested in ≥3 major browsers (Chromium, Firefox, Safari where applicable) | Manual item; extension runs in Chromium only |
| §7.1 | Translations reviewed for meaning, plain language, culture, consistency | Manual only |
| §7.2 | Plain language in English and Urdu; evidence of content review | Manual only |
| §7.3 | Test on low-end devices and constrained networks; no dependency solely on heavy media; SMS/USSD/assisted fallback where needed | Manual only |
| §8 | Design controls (contrast, focus, labels, responsive, AT testing); "Automated tools SHALL supplement, not replace, manual and user testing" | axe-core covers part; UI states this |
| §9 | Methodology: record automated tool name, version, date, scope and findings; manual testing of every applicable A/AA SC | Reports record tool + axe version, timestamp, sanitized URL, viewport |
| §9.1 | Evidence package includes an "automated test report" and an "Urdu, English, RTL, and plain-language review" | RTLCheck PK can supply the automated part only |
| §11 | Severity (Blocker/Critical/High/Medium/Low) "SHALL be based on user impact, not merely on number of automated tool findings" | We show axe impact and tell users to re-rate |
| §14 | Conformity levels; partial or best-effort compliance must not be described as WCAG 2.2 AA conformity | We never output a conformance claim |

## 2. WCAG 2.2

Source: `https://www.w3.org/TR/WCAG22/` (W3C Recommendation). Directly relevant criteria:
3.1.1 Language of Page, 3.1.2 Language of Parts, 1.3.2 Meaningful Sequence (related to
bidi ordering). Most success criteria need human judgement; automated tools find a subset.
axe-core's README states: "With axe-core, you can find on average 57% of WCAG issues
automatically" and returns uncertain results as "incomplete".

W3C Internationalization (`https://www.w3.org/International/questions/qa-html-dir`):
"Never use CSS to apply the base direction." Put `dir="rtl"` on `<html>` for RTL documents,
and use logical (start/end) properties. This is the basis for PK-RTL-001 and PK-STYLE-001.

## 3. Existing tools

| Tool | What it provides | Source |
|---|---|---|
| **axe-core** | Open-source (MPL-2.0) rules engine, 105 rules in v4.14.1. Lang rules: `html-has-lang`, `html-lang-valid`, `valid-lang`, `html-xml-lang-mismatch`. **No** rules for direction, bidi isolation, script vs language consistency, or RTL CSS. | github.com/dequelabs/axe-core; local `axe.getRules()` |
| **axe DevTools** | Commercial suite on axe-core: extension, linter, CI, AI-assisted "Intelligent Guided Tests", reports. Free vs paid split not detailed on the product page. | deque.com/axe/devtools |
| **WAVE** | Free Chrome/Firefox/Edge extensions; evaluates rendered page locally; WCAG 2.2 / Section 508 checks; states "The absence of errors DOES NOT mean your page is accessible or compliant." | wave.webaim.org/extension, /help |
| **Lighthouse** | Accessibility audits in Chrome DevTools. Deque states Lighthouse has run on axe-core since 2017. *We could not load Google's own scoring page, so this is Deque's claim.* | deque.com/axe/devtools |

### What we reuse instead of rebuilding

- All general WCAG automation: **axe-core** bundled locally, results kept exactly as
  axe reports them (violations → failure, incomplete → manual review, never a pass).
- `html-has-lang`/`html-lang-valid` overlap with PK-LANG-001. We keep PK-LANG-001 because
  it drives the other rules, and we say so in its registry entry.

### Claims we must not make

- "First" or "only" accessibility checker for Pakistan, or that others can't check `lang`.
- That we determine WCAG or DNP-G.110 conformance. WAVE, axe and the DNP draft itself
  all say automated tools cannot.
- That AI makes the tool more accurate. Gemini only explains deterministic findings.

## 4. Differentiation (defensible)

1. **Urdu/RTL rule set not present in axe-core**: direction vs declared language
   (PK-RTL-001), Arabic-script blocks rendered LTR (PK-RTL-002), un-isolated mixed
   Urdu/English runs (PK-MIXED-001), script/lang consistency including Urdu letters
   mislabelled `lang="ar"` (PK-CONTENT-001), and physical CSS in RTL context (PK-STYLE-001).
2. **Mapping to DNP-G.110 v1.0 draft** clauses, kept separate from WCAG and from our
   own heuristics, with an 8-item manual checklist taken from §7–§9.
3. **Explicit confidence states** (failed / potential / manual / passed / not assessed)
   with documented detection method and limitations for each rule.
4. **Bilingual explanations**: optional Gemini explanation in Urdu, bounded by the
   deterministic finding, with consent and a non-AI fallback.

## 5. Gemini API (for the optional explain feature)

Read from aistudio.google.com/docs (ai.google.dev now redirects there):

- Default model **`gemini-3.5-flash-lite`**: stable, free tier, named by Google for new
  projects. Configurable through `GEMINI_MODEL`.
- Free-tier rate limits are not published as a table; they appear per project in AI
  Studio. Limits apply per project, and the daily quota resets at midnight Pacific time.
- Unpaid Services terms (effective 23 March 2026): Google "uses the content you submit
  ... to provide, improve, and develop Google products", "human reviewers may read,
  annotate, and process your API input and output", and "Do not submit sensitive,
  confidential, or personal information". The app shows this before consent.
- Only Paid Services may serve users in the EEA, Switzerland or the UK. Users must be 18+.
- SDK: `@google/genai`, `generateContent` with `responseMimeType: "application/json"` and
  `responseJsonSchema`. The docs call `generateContent` a "legacy" API that is still
  supported; the Interactions API is the new default.
