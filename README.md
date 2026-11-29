# RTLCheck PK

An automated accessibility audit assistant for Urdu, English and right-to-left (RTL)
websites in Pakistan. It has two parts: a Chrome extension that scans the page you have
open, and a Next.js dashboard for triaging, explaining and keeping the reports.

> RTLCheck PK is **not** a certification authority. Automated checks find only part of
> WCAG 2.2. Its reports are not a WCAG conformance claim and not a DNP-G.110 conformity
> declaration. DNP-G.110 v1.0 is itself a public-comment draft.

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
- Optional **Gemini explanation** in English, Urdu or both. It requires consent and is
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
                                         └─ consent + ID token ─► /api/explain ─► Gemini (server key)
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
- Optional: a Firebase project (Spark plan), a Gemini API key (free tier), and a Vercel account

## 6. Installation and local development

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

## 7. Chrome extension installation

1. Get the extension. Either run `npm run package:extension` and extract
   `dist/rtlcheck-pk-extension-v0.1.0.zip`, or download `/downloads/rtlcheck-pk-extension.zip`
   from the deployed site. You can also load `dist/extension/` directly.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder that contains `manifest.json`.
4. Pin **RTLCheck PK**. Open a site, click the icon and press **Scan current page**.
5. Click **Export JSON**, then import the file on the dashboard.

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
| Gemini | Create an API key in AI Studio; check your free-tier limits there | `GEMINI_API_KEY` (server-only) |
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
| `GEMINI_API_KEY` | Optional (enables AI) | **Server-only secret** | https://aistudio.google.com/apikey |
| `GEMINI_MODEL` | Optional | Server | Default `gemini-3.5-flash-lite` |
| `ALLOW_UNAUTHENTICATED_AI` | Optional, dev only | Server | `true` lets local dev call AI without Firebase; ignored in production |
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

## 10. Gemini setup

1. Open https://aistudio.google.com/apikey → **Create API key** (in a new or existing Google Cloud project).
2. Set `GEMINI_API_KEY` in `.env.local` and in Vercel, for **server** use only. Never use a `NEXT_PUBLIC_` name for it.
3. Model: the default is `gemini-3.5-flash-lite`, which was verified on Google's model and pricing pages on
   2026-11-29 as stable with free-tier access. To change it, set `GEMINI_MODEL`. Check current models at
   https://ai.google.dev/gemini-api/docs/models and your limits in AI Studio. Free-tier limits are
   per project and the daily quota resets at midnight Pacific time.
4. Free-tier data use: Google may use free-tier prompts and responses to improve its
   products, and human reviewers may read them. The app shows this before asking for consent.
   Free-tier apps may not serve users in the EEA, Switzerland or the UK; use a paid key there.
5. Production AI also requires Firebase Auth. Every request must carry a Firebase ID token.

## 11. Vercel deployment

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
vercel env add GEMINI_API_KEY production      # repeat for each variable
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
- [ ] Explain with Gemini works in English and Urdu. Revoke consent in Settings and confirm it asks again.
- [ ] `curl -X POST https://<app>/api/explain -H 'content-type: application/json' -d '{}'` returns 401 (`auth_required`).
- [ ] `GET /api/explain` shows `aiConfigured: true` and no key.
- [ ] Unauthorized Firestore access is denied. In Firebase console → Firestore → Rules → **Rules Playground**:
      `get` on `/users/uidA/reports/abcdefgh-1` while authenticated as `uidB` → **denied**; unauthenticated → **denied**;
      `update` as the owner → **denied**; `get` as `uidA` → allowed.

## 13. Known limitations

- Automated scanning covers part of WCAG 2.2 (axe-core claims about 57% of issues on average). Manual review is still required.
- Only the top-level document is scanned. Iframes are listed in report notes but not assessed. Shadow DOM is checked by axe-core only.
- Script detection cannot tell Urdu from other Arabic-script languages. Urdu-indicative letters also occur in Pashto, Sindhi and Punjabi.
- PK-STYLE-001 lists declarations; it does not check whether they apply to rendered elements. Cross-origin stylesheets are not read.
- Translation completeness, equivalence and plain language cannot be assessed automatically and are never claimed.
- The rate limit is in memory, per serverless instance. The Gemini project quota is the real upper bound.
- The CSP has no nonce-based `script-src`; framing, plugins, `<base>` and form targets are locked down.
- Firestore rules are not emulator-tested, because Java was unavailable here. Verify them in production (§12).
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
5. Optional: give consent, then **Explain with Gemini** (Urdu).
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
