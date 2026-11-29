# RTLCheck PK

An automated accessibility audit assistant for Urdu, English and right-to-left (RTL)
websites in Pakistan. It has two parts: a Chrome extension that scans the page you have
open, and a Next.js dashboard for triaging, explaining and keeping the reports.

> RTLCheck PK is **not** a certification authority. Automated checks find only part of
> WCAG 2.2. Its reports are not a WCAG conformance claim and not a DNP-G.110 conformity
> declaration. DNP-G.110 v1.0 is itself a public-comment draft.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Famarjaleelbanbhan%2Frtlcheck-pk&project-name=rtlcheck-pk&repository-name=rtlcheck-pk&env=NEXT_PUBLIC_FIREBASE_API_KEY%2CNEXT_PUBLIC_FIREBASE_AUTH_DOMAIN%2CNEXT_PUBLIC_FIREBASE_PROJECT_ID%2CNEXT_PUBLIC_FIREBASE_APP_ID&envDescription=Firebase%20Web%20app%20config%20%28public%20identifiers%2C%20not%20secrets%29%20from%20Firebase%20console%20%3E%20Project%20settings%20%3E%20General%20%3E%20Your%20apps.%20No%20Gemini%20key%3A%20users%20bring%20their%20own%20in%20Settings.&envLink=https%3A%2F%2Fgithub.com%2Famarjaleelbanbhan%2Frtlcheck-pk%2Fblob%2Fmain%2Fdocs%2FDEPLOYMENT.md%23firebase-values&envDefaults=%7B%22NEXT_PUBLIC_FIREBASE_PROJECT_ID%22%3A%22rtlcheck-pk%22%2C%22NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN%22%3A%22rtlcheck-pk.firebaseapp.com%22%7D)

The button deploys **your own copy** (it clones the repository into your GitHub account and asks for the four
public Firebase values; no Gemini key is needed). To deploy this repository itself with automatic deploys on push
to `main`, import it in Vercel instead. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

![Landing page](docs/screenshots/landing.png)

## 1. Problem

General-purpose checkers such as axe-core, WAVE and Lighthouse cover WCAG well. They do
not check whether an Urdu page actually renders right-to-left, whether Urdu text is
labelled as English or Arabic, whether mixed Urdu/English strings are isolated, or whether
the CSS flips for RTL. These problems break screen-reader pronunciation and reading order
for Urdu users. Pakistan's draft national standard DNP-G.110 (§7.1) asks federal citizen
services for co-equal Urdu/English content with correct language and direction metadata.
See [docs/RESEARCH_AND_DIFFERENTIATION.md](docs/RESEARCH_AND_DIFFERENTIATION.md).

## 2. Implemented features

**Chrome extension (Manifest V3)**
- Scans the active tab only, and only when you click **Scan current page**.
- Runs axe-core 4.14.1, bundled locally, with tags wcag2a/aa, wcag21a/aa, wcag22aa and best-practice.
- Runs 7 RTLCheck PK custom rules:

  | Rule | Checks | Basis |
  |---|---|---|
  | PK-LANG-001 | `<html lang>` present and valid BCP 47 | WCAG 3.1.1, DNP draft |
  | PK-LANG-002 | Urdu/English language switch discoverable | DNP draft §7.1, heuristic |
  | PK-RTL-001 | Document direction matches declared language; invalid `dir`; `dir=auto`; CSS-only RTL | DNP draft, W3C i18n |
  | PK-RTL-002 | Arabic-script text blocks rendered LTR | DNP draft, heuristic |
  | PK-MIXED-001 | Mixed Urdu/Latin runs without `<bdi>`/`dir`/Unicode isolates | heuristic |
  | PK-CONTENT-001 | Script vs `lang` consistency (unmarked Urdu, English inside `lang=ur`, Urdu letters under `lang=ar`) | WCAG 3.1.2, heuristic |
  | PK-STYLE-001 | Asymmetric physical left/right CSS in an RTL context (same-origin + inline only) | heuristic |

- Every custom finding has a status: **Confirmed automated failure**, **Potential issue**,
  **Manual review required**, **Passed automated check** or **Not assessed**. axe-core
  "incomplete" results stay as manual review and are never counted as passes.
- Shows findings in the popup and exports schema-validated JSON (file or clipboard).

**Web app**
- Landing page, Dashboard (import, recent reports, setup status, test fixtures), History
  (search and filters), Audit report (metadata, summary, filterable findings table, manual
  checklist, passes, notes), Finding detail (evidence, selectors, fix, rule reference,
  explanation), Rules reference, Settings (theme, explanation language, AI consent, account, data deletion).
- Import by file, drag-and-drop or paste. Files must be 2 MB or less and pass Zod schema v1;
  schema versions are handled through a migration table.
- Labels distinguish **Extension scan** from **TEST FIXTURE**, and **This browser only**
  from **Firebase**. The app never claims it scanned anything itself.
- Export JSON, and Print / save as PDF (print stylesheet includes full finding details).
- Optional **Gemini explanation** in English, Urdu or both, using **each user's own Gemini API key** (BYOK). It requires consent and is
  limited to the deterministic finding. A non-AI explanation is always shown.
- Optional **Firebase**: anonymous guest session, Google sign-in (upgrades the guest), and
  Firestore history under `users/{uid}/reports/{reportId}`.
- Local-only mode, clearly labelled, when Firebase is not configured.
- Light and dark themes, responsive down to 320 px, skip link, visible focus. The app's own
  pages are checked with axe-core in its E2E tests.

![Report](docs/screenshots/report.png)

## 3. Architecture

```
Chrome tab ──click──► popup ──executeScript──► scanner.js (axe-core + PK rules, isolated world)
                         │ validated Report v1 JSON
                         ▼
             export file / copy ──► Dashboard (Next.js) ──► IndexedDB (local)
                                         │                  └─opt-in─► Firestore users/{uid}/reports
                                         └─ consent + user's own key (header) ─► /api/explain ─► Gemini
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · Security: [docs/SECURITY.md](docs/SECURITY.md) · Tests: [docs/TESTING.md](docs/TESTING.md)

## 4. Technology stack

Next.js 16.4 (App Router, Cache Components, Turbopack) · React 19.3 · TypeScript strict ·
Tailwind CSS 4 · Lucide · Zod 4 · axe-core 4.14.1 · Chrome MV3 + esbuild · Firebase JS SDK 13
(Auth, Firestore) · firebase-admin 14 (ID-token verification only) · `@google/genai` 3.6 ·
Vitest 5 · Playwright 1.65 + @axe-core/playwright · Vercel.

## 5. Requirements

- Node.js ≥ 20.9 (developed on 22.23) and npm 10
- Chrome or Chromium ≥ 120
- Optional: a Firebase project (Spark plan) and a Vercel account. Each user who wants AI explanations brings their own Gemini API key.

## 6. Installation and local development

Develop inside the WSL Linux filesystem; Windows drives (`/mnt/d`) are 5–35× slower for Node tooling ([measurements](docs/DEPLOYMENT.md#2-local-development-wsl)).

```bash
git clone https://github.com/amarjaleelbanbhan/rtlcheck-pk.git
cd rtlcheck-pk
npm install
cp .env.example .env.local          # optional; empty = local-only mode, no AI
npm run build:extension             # dist/extension (needed once before dev)
npm run dev                         # http://localhost:3000
```

`npm run build` runs `prebuild` first. That step builds and zips the extension into
`public/downloads/rtlcheck-pk-extension.zip` and copies the fixture reports to
`public/test-fixtures/`.

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit tests |
| `npm run build` | Extension package and production build |
| `npm run test:extension` | Real scanner and extension popup in Chromium |
| `npm run test:e2e` | Build, then dashboard E2E |
| `npm run package:extension` | `dist/rtlcheck-pk-extension-v0.1.0.zip` |
| `npm run fixtures:serve` | Test pages on http://127.0.0.1:4173 |

## 7. Download Chrome Extension

The extension is not published on the Chrome Web Store. Get it in one of these ways:

- From the deployed site: `https://<your-domain>/downloads/rtlcheck-pk-extension.zip` (built from the same commit).
- Locally: `npm run package:extension` produces `dist/rtlcheck-pk-extension-v0.1.0.zip`. You can also load `dist/extension/` directly.

Install:

1. Download the ZIP.
2. Extract it.
3. Open `chrome://extensions`.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the extracted extension directory (the folder that contains `manifest.json`).

Then pin **RTLCheck PK**, open a site, click the icon, press **Scan current page**, and **Export JSON** for the dashboard.

Notes:
- `chrome://` pages and the Chrome Web Store cannot be scanned. Chrome blocks this, and the popup says so.
- To scan `file://` pages, enable **Allow access to file URLs** on the extension's details
  page, or use `npm run fixtures:serve`.
- The popup's **Open dashboard** button opens `RTLCHECK_DASHBOARD_URL`. This is set at extension
  build time; Vercel builds use the production domain automatically.
- The extension is not published on the Chrome Web Store.

## 8. External services: what you need to connect

| Service | What you need to do | Required configuration |
|---|---|---|
| GitHub | Repository already created and pushed (see §17) | `amarjaleelbanbhan/rtlcheck-pk` |
| Firebase | Create a project, register a Web app | 4 `NEXT_PUBLIC_FIREBASE_*` values |
| Firebase Auth | Enable **Anonymous** (required) and **Google** (optional); add the Vercel domain to Authorized domains | Console settings |
| Firestore | Create a database (production mode) and publish `firebase/firestore.rules` | Rules |
| Gemini | Nothing to deploy. Each user adds their own key in **Settings** (BYOK). Optionally set the model | `GEMINI_MODEL` (optional, not secret) |
| Vercel | Import the GitHub repo (Next.js preset) | — |
| Vercel environment | Add the variables below for Production (and Preview if wanted) | Env vars |
| Chrome | Load the unpacked extension | `dist/extension` or ZIP |

### Environment variables

| Variable | Required? | Exposure | Where to get it |
|---|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Optional (all 4 needed for Firebase) | Public (browser) | Firebase console → Project settings → Your apps → SDK config `apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Optional | Public | same, `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Optional, but **required for AI** (token verification) | Public | same, `projectId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Optional | Public | same, `appId` |
| `GEMINI_MODEL` | Optional | Server (not secret) | Default `gemini-3.5-flash-lite` |

There is **no `GEMINI_API_KEY`**. Do not add one to Vercel: the app ignores it and has no shared-key fallback.
| `RTLCHECK_DASHBOARD_URL` | Optional | Build time | Popup "Open dashboard" target |

The Firebase web config values are identifiers, not secrets. Access is enforced by the
security rules. `NEXT_PUBLIC_*` values are inlined at build time, so **redeploy after
changing them**.

## 9. Firebase setup

1. Go to https://console.firebase.google.com → **Add project**. The Spark (free) plan is enough.
2. Project settings → General → **Your apps** → add a **Web** app. Copy `apiKey`, `authDomain`,
   `projectId` and `appId` into `.env.local` and into Vercel.

### Firebase Authentication

3. Authentication → **Get started** → Sign-in method:
   - Enable **Anonymous** (required; it gives the guest session).
   - Enable **Google** (optional; it upgrades a guest to a Google account and keeps the uid).
4. Authentication → Settings → **Authorized domains**: add your Vercel domain, e.g.
   `rtlcheck-pk.vercel.app`. `localhost` is there by default.

### Firestore

5. Firestore Database → **Create database** → **Production mode** → choose a location
   (for example `asia-south1`).

### Firestore security rules

6. Publish `firebase/firestore.rules`. Either way works:
   - Console: Firestore → **Rules** → paste the file contents → **Publish**.
   - CLI: `npx firebase-tools login`, then
     `npx firebase-tools deploy --only firestore:rules --project <projectId>`
     (`firebase.json` is included).

   The rules allow each user to read, create and delete only `users/{their uid}/reports/*`,
   check every field and its size, deny updates, and deny everything else.

## 10. Gemini: bring your own key (BYOK)

**What BYOK means.** RTLCheck PK has no application-wide Gemini key. Each person who wants AI explanations
enters their own Google Gemini API key. Their requests run on their own Google project and count against
their own quota and billing. The project owner pays nothing for other users' Gemini use. Nothing else needs
a key: the scanner, import, reports, export and built-in explanations all work without one.

**Create a key.** Open https://aistudio.google.com/apikey → **Create API key**. This creates or uses a Google
Cloud project you own. Free-tier rate limits are per project and visible in AI Studio; the daily quota resets
at midnight Pacific time. Free-tier apps may not serve users in the EEA, Switzerland or the UK; use a paid key there.

**Configure it.** Go to **Settings → Gemini API key**:
- Paste the key. It is masked by default; use the eye button to show or hide it. Click **Save key**.
- **Test connection** sends one minimal real request (“Reply with OK”, at most 5 output tokens) to the
  configured model with your key. "Connected" appears only if Google accepts it. Errors name the cause: invalid
  key, permission denied (API not enabled or key restricted), model not available, quota exhausted, rate
  limited, Gemini unavailable, network failure or timeout, or region not supported.
- **Replace key** and **Remove key** take effect immediately. The model in use is shown; the server sets it
  with `GEMINI_MODEL` (default `gemini-3.5-flash-lite`, verified 2026-11-29).

**Where the key is stored.**
- In the browser tab's `sessionStorage` only. It survives navigation and reloads, and the browser discards it
  when the tab or browser session ends.
- It is never saved to Firestore, your Firebase profile, IndexedDB, localStorage, reports, exports or URLs.
- `sessionStorage` is **not encrypted**. Any script running on this origin can read it, so an XSS bug in the
  app would expose it. Use a key you can revoke, restrict it in Google Cloud if you can, and remove it when done.

**Temporary server-side handling (disclosure).** Google's API must be called from a server, so the key goes over
HTTPS to RTLCheck PK's own server (on Vercel) in an `X-Gemini-Api-Key` request header. This happens only when
you click Test connection or Explain. The server:
1. checks your Firebase ID token if Firebase is configured, and applies a per-user (or per-IP) rate limit;
2. reads the key from the header, creates a Gemini client for this one request, and calls Google;
3. returns a validated result with `Cache-Control: no-store`. The key goes out of scope when the request ends;
   it is not stored, cached or logged by the app, and error messages never repeat it or Google's raw error text.

Hosting infrastructure (Vercel) terminates TLS and processes the request in transit; the app does not log
request headers.

**What goes to Google.** Your key, plus one finding: rule ID, status, severity, title, description, WCAG
numbers, remediation, up to 5 selectors and evidence snippets, and the page `lang`/`dir`. No URL, page title,
cookies, form values or full page content. The finding page shows the exact JSON before you send it.
Google may use free-tier content to improve its products, and human reviewers may read it; the app asks for
consent first.

**Remove the key.** Settings → **Remove key**, or close the tab. To revoke it everywhere, delete it in AI Studio.

## 11. Vercel deployment

Full guide, including the one-click button, automatic deploys from `main`, previews and troubleshooting:
**[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.


1. https://vercel.com/new → import `amarjaleelbanbhan/rtlcheck-pk`. The framework is detected as
   Next.js; keep the defaults (`npm run build`, which runs `prebuild`).
2. Add the environment variables from §8 under **Settings → Environment Variables**.
3. Deploy. Then add the `*.vercel.app` domain to Firebase Authorized domains, and redeploy
   if you added Firebase variables after the first build.
4. The Hobby plan is for personal, non-commercial use. Check Vercel's current plan terms
   before using it for commercial work.

CLI alternative (already authenticated on this machine):

```bash
vercel link
vercel env add NEXT_PUBLIC_FIREBASE_PROJECT_ID production   # repeat for each variable
vercel --prod
```

## 12. Production testing checklist

Run these against the live URL:

- [ ] `/`, `/dashboard`, `/history`, `/rules`, `/settings` load with no console errors, on desktop and at 375 px.
- [ ] `/downloads/rtlcheck-pk-extension.zip` downloads. Load it unpacked; **Open dashboard** opens the production URL.
- [ ] Scan a real page and a fixture page, export, and import on the dashboard. Findings and details render.
- [ ] Invalid JSON and a file over 2 MB are rejected with a message.
- [ ] Header badge reads "Firebase connected"; Settings shows a guest session.
- [ ] **Save to Firebase** on a report; it appears in History under Firebase. Open it in a different browser after Google sign-in.
- [ ] Settings → add your own Gemini key → **Test connection** shows "Connected". A wrong key shows "Google rejected this API key".
- [ ] Explain with Gemini works in English and Urdu. Revoke consent in Settings and confirm it asks again.
- [ ] Remove the key: the finding page shows "Add your own Gemini API key in Settings to enable AI explanations."
- [ ] `curl -X POST https://<app>/api/explain -H 'content-type: application/json' -d '{}'` without a key returns 401 (Firebase configured) or 400 `missing_api_key`.
- [ ] `GET /api/explain` returns `{"byok":true,"model":…,"authRequired":true}` and no key.
- [ ] Unauthorized Firestore access is denied. In Firebase console → Firestore → Rules → **Rules Playground**:
      `get` on `/users/uidA/reports/abcdefgh-1` while authenticated as `uidB` → **denied**; unauthenticated → **denied**;
      `update` as the owner → **denied**; `get` as `uidA` → allowed.

## 13. Known limitations

- Automated scanning covers part of WCAG 2.2 (axe-core claims about 57% of issues on average). Manual review is still required.
- Only the top-level document is scanned. Iframes are listed in report notes but not assessed. Shadow DOM is checked by axe-core only.
- Script detection cannot tell Urdu from other Arabic-script languages. Urdu-indicative letters also occur in Pashto, Sindhi and Punjabi.
- PK-STYLE-001 lists declarations; it does not check whether they apply to rendered elements. Cross-origin stylesheets are not read.
- Translation completeness, equivalence and plain language cannot be assessed automatically and are never claimed.
- The server rate limit is in memory, per serverless instance (best effort). Each user's own Gemini quota is enforced by Google.
- The BYOK key sits unencrypted in `sessionStorage` and passes through the app's server for each AI request (see §10).
- The CSP has no nonce-based `script-src`; framing, plugins, `<base>` and form targets are locked down.
- Firestore rules are not emulator-tested, because Java was unavailable here. Verify them in production (§12) and with the Rules Playground (docs/DEPLOYMENT.md §5).
- The 900 000-character payload cap counts characters, but Firestore's 1 MiB document limit counts bytes. A very large report with much Urdu text could exceed it; Save to Firebase then shows the error, and the report stays in local history.
- Signing out starts a new guest session automatically. Guest-only Firebase reports stay with the old anonymous uid.
- Severity is axe-core's impact scale. DNP-G.110 §11 requires judging severity by user impact during manual review.
- `npm audit` reports "4 high" **packages**. They all trace to two `@grpc/grpc-js` advisories: GHSA-m9gg-hp2v-232j
  (high) and GHSA-f596-whhp-79r4 (low), in the copy (1.9.16) that `firebase` pins via `@firebase/firestore ~1.9.0`.
  Both affect gRPC **servers** only. That copy is not in browser bundles; it is inlined into server chunks that
  are never loaded (checked at runtime). No upstream fix exists yet, and no override or downgrade was applied.
  Details: [docs/SECURITY.md](docs/SECURITY.md#dependency-audit-29-nov-2026).

## 14. Troubleshooting

| Symptom | Fix |
|---|---|
| Popup: "This page cannot be scanned" | chrome:// and Web Store pages are blocked. For file:// pages, enable "Allow access to file URLs". |
| Popup: "Could not load file 'scanner.js'. It isn't UTF-8 encoded." | Rebuild with `npm run build:extension`. The build escapes non-ASCII characters; a hand-edited bundle can break this. |
| Badge says "Firebase error: … operation-not-allowed" | Enable Anonymous sign-in in Firebase Auth. |
| Google sign-in: unauthorized-domain | Add the domain to Firebase Auth → Authorized domains. |
| Save to Firebase: permission denied | Publish `firebase/firestore.rules`. If the report was already saved, delete the cloud copy first (reports are immutable). |
| AI: "requires Firebase Authentication" | Set the `NEXT_PUBLIC_FIREBASE_*` variables (at least `PROJECT_ID`) and redeploy. |
| AI: quota exhausted | The free-tier limit was hit; wait or use a paid key. The built-in explanation still works. |
| Changed env vars have no effect | `NEXT_PUBLIC_*` are build-time values. Redeploy. |
| Playwright: `libnspr4.so` missing | See [docs/TESTING.md](docs/TESTING.md). |

## 15. Demo (with test fixtures)

1. Run `npm run fixtures:serve` and open http://127.0.0.1:4173/wrong-direction.html (a TEST FIXTURE page).
2. Click the extension icon → **Scan current page**. You see real axe-core and PK rule results.
3. **Export JSON**, then on the dashboard choose **Import**.
4. Open "RTL language "ur" declared but document is LTR". Read the evidence and fix.
5. Optional: add your own key in Settings, give consent, then **Explain with Gemini** (Urdu).
6. **Save to Firebase**, then **Print / save PDF**.
7. Compare with `ur-accessible.html`, which shows no PK failures, to see where false positives are and are not raised.

Without the extension, use **Dashboard → Test fixture reports**. These are real scanner
output on the fixture pages, labelled TEST FIXTURE.

## 16. Research references

- DNP-G.110 STD v1.0 (Public Comment Draft, PILOT, 8 Oct 2026): https://standards.dnp.gov.pk/DNP-G-110
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- W3C i18n, structural markup and RTL: https://www.w3.org/International/questions/qa-html-dir
- axe-core: https://github.com/dequelabs/axe-core (MPL-2.0; its notices ship in `scanner.js.LEGAL.txt`)
- WAVE: https://wave.webaim.org/help
- Gemini API models and terms: https://ai.google.dev/gemini-api/docs/models · https://ai.google.dev/gemini-api/terms

## 17. GitHub

Repository: https://github.com/amarjaleelbanbhan/rtlcheck-pk (public, branch `main`).

## License

No license has been chosen for the RTLCheck PK source yet. Add a `LICENSE` file before
accepting outside contributions. Bundled axe-core is MPL-2.0.
