# Testing

| Command | What it runs | Environment |
|---|---|---|
| `npm run lint` | ESLint (Next core-web-vitals + TS) | — |
| `npm run typecheck` | `tsc --noEmit`, strict | — |
| `npm run test` | Vitest: custom rules on fixture pages (jsdom), schema/import validation, sanitizers, axe mapping, Gemini route (SDK mocked), auth/rate-limit paths | Node |
| `npm run test:extension` | Builds the prod and test extensions, then Playwright: **real scanner** (axe-core + rules) on every fixture in Chromium, plus the **unpacked test extension's popup** (scan, render, export, forbidden page) and a production manifest permission check | Chromium |
| `npm run test:e2e` | `next build`, then Playwright against `next start`: import, rejection paths, XSS-as-text, fixtures, history/delete, settings, keyboard, mobile overflow, API errors, security headers, **axe-core on the app's own pages** (light and dark) | Chromium, local-only mode, no Gemini key |

## Fixtures

`fixtures/pages/*.html` are test data. Positive pages: `en-accessible`, `ur-accessible`.
Negative pages: `missing-lang`, `wrong-direction`, `mixed-script`, `physical-css`.
`npm run fixtures:serve` serves them on http://127.0.0.1:4173 for manual scanning.
`test:extension` regenerates `fixtures/reports/*.json`, each labelled
`scan.method: "fixture-harness"`.

## Linux without Chromium system libraries

If Playwright reports `libnspr4.so: cannot open shared object file`, either run
`sudo npx playwright install-deps chromium`, or extract the packages without root:

```bash
mkdir -p ~/.cache/pw-libs && cd ~/.cache/pw-libs
apt-get download libnspr4 libnss3 libasound2t64
for f in *.deb; do dpkg-deb -x "$f" root; done
export LD_LIBRARY_PATH=$HOME/.cache/pw-libs/root/usr/lib/x86_64-linux-gnu
```

## What is not covered by automated tests

- Firestore security rules. No emulator tests: the Firebase emulator needs Java, which is
  not available in the build environment. Verify them after deployment (see README → Production testing).
- Firebase Auth and Firestore against a real project.
- Live Gemini calls. The route is tested with the SDK mocked.
- The `activeTab` grant from a real toolbar click. Automation cannot click the toolbar,
  so the test build uses a host permission instead.
