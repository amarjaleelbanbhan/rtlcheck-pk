# Security and privacy

## Extension

- Permissions are `activeTab` and `scripting` only. The extension can reach a tab only after
  the user clicks its toolbar button. There are no host permissions, no content scripts and
  no background worker. The test build adds `http://127.0.0.1/*` and an empty worker for
  automation only. `tests/e2e/extension.spec.ts` asserts that the production manifest has neither.
- All code is bundled locally (axe-core included). No remote code. MV3 CSP:
  `script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- The scanner runs in the isolated world. It skips `input`, `textarea`, `select`,
  `contenteditable`, `script` and `style` text. It reads no cookies or storage and sends no network requests.
- axe node HTML is cut to the opening tag. `value`, `data-*`, `placeholder`, `autocomplete` and
  token/secret/password/session/key/email/phone attributes are redacted. URL query strings are stripped.
- Page URLs lose query, fragment and credentials. `file:` URLs keep only the file name.
- Cross-origin stylesheets are counted as "not assessed". The scanner never re-fetches them
  and never bypasses CORS.
- The popup builds its DOM with `textContent`, never `innerHTML`.
- The bundle is escaped to ASCII, because Chrome refuses injected files that contain Unicode noncharacters.

## Web app

- Every imported or stored report (file, paste, IndexedDB, Firestore) goes through
  `parseReportText/Value`. That means a 2 MB limit, a Zod schema with bounded fields,
  https-only reference URLs and version checks.
- Nothing from a report or from Gemini is rendered as HTML. The only
  `dangerouslySetInnerHTML` is the constant theme boot script in `layout.tsx`.
- Headers: `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none';
  object-src 'none'; base-uri 'self'; form-action 'self'; connect-src …` (see the BYOK section), `nosniff`, a strict referrer policy
  and a Permissions-Policy. There is no nonce-based `script-src` (see Known limitations).

## Gemini (BYOK: bring your own key)

There is no application-wide Gemini key. `GEMINI_API_KEY` is not read anywhere; a test asserts it is ignored.

**Client**
- `src/lib/ai/key-store.ts` keeps the user's key in `sessionStorage` (`rtlcheck-pk:gemini-api-key`). It survives
  reloads in the tab and is discarded when the session ends. It is never written to localStorage, IndexedDB,
  Firestore, reports, exports or URLs; unit and E2E tests check each of these.
- The UI masks the key (password input, last 4 characters in status), with a show/hide toggle and immediate Remove.
- Not encrypted: any script on the origin can read it. XSS on this site would expose it. Mitigations: no
  `innerHTML` of untrusted data, `frame-ancestors 'none'`, and the key is not persisted across sessions.

**Transport and server** (`src/lib/server/byok.ts`, `api/explain`, `api/gemini/test`)
- The key is sent over HTTPS in the `X-Gemini-Api-Key` header, never in a query string or body. The body schema
  is strict and rejects an `apiKey` field.
- Order of checks: client IP, then identity (Firebase ID token when Firebase is configured, otherwise the IP),
  then rate limits, then a key shape check (`^[A-Za-z0-9_-]{20,200}$`, which also blocks header injection), then
  body validation.
  - Client IP comes from `x-real-ip` (set by Vercel), else the **rightmost** `x-forwarded-for` hop. On Vercel a
    missing IP fails closed with 400.
  - Limits apply **per identity and per IP**, so minting new anonymous Firebase uids does not reset them.
    explain: 6/min and 100/day per user, 20/min and 300/day per IP. Key test: 5/min and 50/day per user,
    10/min and 60/day per IP. The limiter is in memory, per instance, with a hard cap of 10 000 tracked keys
    (oldest evicted first).
  - The body is read as a stream and aborted past 16 KB, whatever `content-length` claims.
- A new `GoogleGenAI({ apiKey })` is built inside each request. There is no module-level client or cache, so a
  key cannot be reused for another user (tested with two keys and a keyless third request).
- Google errors are mapped to fixed messages (`invalid_api_key`, `permission_denied`, `model_not_found`,
  `quota_exceeded`, `rate_limited`, `upstream_unavailable`, `network_error`, `region_unsupported`). Upstream text
  is never returned, because it could echo the key. Logs contain only the error class name; tests capture all
  console output and assert no key appears.
- All responses send `Cache-Control: no-store, private` and `Vary: authorization`.
- CSP `connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com https://*.firebaseio.com` limits where page
  script can send data, so an XSS could not `fetch` the session key to an arbitrary host. It is not a full
  defence: there is no nonce-based `script-src`, and Google hosts are allowed.
- Residual risk: the key exists in server memory for the duration of one request, and the hosting provider
  terminates TLS. The app cannot control provider-level request logging; Vercel does not log request headers
  by default.

**Independent review (29 Nov 2026).** A separate read-only review of the BYOK diff found no critical issues.
It reported 4 medium risks: spoofable/shared IP rate-limit identity, anonymous-uid churn bypassing limits,
unbounded limiter memory, and buffered body read before the size check. It also flagged the missing CSP
`connect-src`, plus 2 nits (`Vary` header; inconsistent statuses and over-broad network-error mapping). All were fixed
as described above, with regression tests in `tests/unit/ai.test.ts`.

**Prompt and output.** Finding data is marked untrusted. The model may not change statuses, invent findings,
cite criteria outside the finding, or claim compliance. Output is validated by Zod on the server and in the
browser, `<script`/`on*=` are neutralised in code examples, and everything is rendered as text.

## Firestore

`firebase/firestore.rules`: only `users/{uid}/reports/{reportId}` is accessible.

- Read and delete: owner only.
- Create: owner only, with an exact key set, type and size checks, `importedAt == request.time`,
  and a payload of 900 000 chars or less.
- Update: denied. Everything else: denied.

There are no service-account credentials in the frontend or the repository.

## Dependency audit (29 Nov 2026)

Raw evidence: [`security/npm-audit-2026-11-29.json`](security/npm-audit-2026-11-29.json) (full `npm audit --json`),
[`security/npm-explain-grpc-2026-11-29.txt`](security/npm-explain-grpc-2026-11-29.txt).

### What npm audit reports

`npm audit` prints "4 high severity vulnerabilities". That number counts **packages**, not advisories:
`@grpc/grpc-js` is the only package with advisories, and `@firebase/firestore`,
`@firebase/firestore-compat` and `firebase` are flagged only because they depend on it.
An earlier version of this document called these "4 high advisories", which was wrong.

| Advisory | CVE | Severity | Affected | Patched | Component |
|---|---|---|---|---|---|
| [GHSA-m9gg-hp2v-232j](https://github.com/advisories/GHSA-m9gg-hp2v-232j): `getAuthContext` can return unauthorized client certificates as authorized when server credentials use `requireClientCertificate: false` (CWE-295) | CVE-2026-101916 | High, CVSS 7.4 | `<1.13.6`, `>=1.14.0 <1.14.5` | 1.13.6 / 1.14.5 | gRPC **server** |
| [GHSA-f596-whhp-79r4](https://github.com/advisories/GHSA-f596-whhp-79r4): a crashing method handler's error message is sent to the client in the status message (CWE-550) | CVE-2026-101915 | **Low**, CVSS 3.7 | same | same | gRPC **server** |

### Dependency chain

Two copies are installed:

| Copy | Version | Path | Status |
|---|---|---|---|
| A | **1.9.16** | `firebase@13.4.0` → `@firebase/firestore@4.20.0` (declares `@grpc/grpc-js: "~1.9.0"`) | Vulnerable range |
| B (removed 29 Nov) | 1.14.7 | `firebase-admin@14.5.1` → optional `@google-cloud/firestore@9.4.1` → `google-gax@6.17.0` | Patched (≥1.14.5) |

### Where copy A ends up

- **Browser bundles: not included.** `@firebase/firestore`'s `browser` export (`dist/index.esm.js`) has no
  reference to `@grpc/grpc-js`; the browser SDK uses WebChannel/fetch. A search of `.next/static` found only
  Firestore setting names (`grpcFlowControlWindow`), no grpc-js code.
- **Server bundle: included but not loaded.** Turbopack compiles client components for SSR. Through
  `src/lib/firebase/{client,reports}.ts` it pulls in Firestore's `node` build, which inlines grpc-js 1.9.16 into
  two async SSR chunks. Those modules are reached only through `import()` calls inside `useEffect` and click
  handlers (`providers.tsx`, `report-view.tsx`, `settings-view.tsx`, `ai-panel.tsx`, `reports-repo.ts`), which
  never run during server rendering.
  Runtime check: `next start` with a `Module._load` hook, every route requested (`/`, `/dashboard`, `/history`,
  `/rules`, `/settings`, `/report`, `/report/finding`, GET/POST `/api/explain`). The hook recorded 49 SSR chunk
  loads and **0** loads of the grpc/Firebase chunks.
- **Server code that does run:** `src/lib/server/auth.ts` verifies Firebase ID tokens with `jose` over HTTPS
  (JWKS fetch). `firebase-admin`, and with it copy B, was removed after it failed to load on Vercel.

### Reachability

Both advisories need a **gRPC server**, created with `ServerCredentials` and serving method handlers. This app
creates no gRPC server: there is no `ServerCredentials`, `new Server(` or `getAuthContext` in `src/`, and the
Firestore SDK is a gRPC *client*. Its node build does not call `getAuthContext` at all. The vulnerable
functionality is **present on disk and in the server bundle but unreachable**.

### Fix options considered

| Option | Decision |
|---|---|
| `npm audit fix --force` | Rejected. It installs `firebase@9.14.0`, a four-major downgrade, and was not run. |
| Upgrade Firebase | Not possible. The latest `@firebase/firestore` (4.20.0) still pins `~1.9.0`, and 1.9.16 is the last 1.9.x release, with no patched 1.9 line. |
| `overrides` to `@grpc/grpc-js@^1.13.6` for `@firebase/firestore` | Not applied. It violates the range Firestore declares (`~1.9.0`). Firestore's node gRPC path cannot be exercised here without a real project or emulator, and the override would only change code that is never loaded. |
| Keep as is, document, re-check | **Chosen.** |

### Remaining risk

- If server-side code ever starts using the Firestore **client** SDK (`firebase/firestore` in a route handler or
  server component), grpc-js 1.9.16 would be loaded as a gRPC client. Even then, neither advisory applies to
  clients. Re-audit if that changes.
- Scanners such as `npm audit` and Dependabot will keep reporting these until Firebase moves off `~1.9.0`.
  Re-check with `npm view @firebase/firestore dependencies` on each Firebase upgrade.
