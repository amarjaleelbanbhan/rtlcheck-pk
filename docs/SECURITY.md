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
  object-src 'none'; base-uri 'self'; form-action 'self'`, `nosniff`, a strict referrer policy
  and a Permissions-Policy. There is no nonce-based `script-src` (see Known limitations).

## Gemini endpoint (`POST /api/explain`)

- `GEMINI_API_KEY` is server-only and never `NEXT_PUBLIC_`.
- A request needs a valid Firebase ID token (anonymous or Google). `ALLOW_UNAUTHENTICATED_AI=true`
  is honoured only when `NODE_ENV !== "production"`.
- The body is capped at 16 KB and checked by a strict Zod schema. `consent: true` is required
  and unknown keys are rejected. The request never contains a URL, title or report ID.
- Rate limit: 6 requests/minute and 100/day per user. The limiter is in memory, so on
  serverless it applies per instance (best effort).
- The prompt marks finding data as untrusted and tells the model not to follow
  instructions in it, not to change the status, not to cite criteria outside the
  finding, and not to claim compliance.
- Output is parsed as JSON and validated with Zod on the server and again in the browser.
  `<script` and `on*=` are neutralised in code examples. Code is shown as text.
- Gemini 429 becomes `upstream_rate_limited`. Invalid output becomes `invalid_model_response`.
  The UI keeps the deterministic explanation in every case.

## Firestore

`firebase/firestore.rules`: only `users/{uid}/reports/{reportId}` is accessible.

- Read and delete: owner only.
- Create: owner only, with an exact key set, type and size checks, `importedAt == request.time`,
  and a payload of 900 000 chars or less.
- Update: denied. Everything else: denied.

There are no service-account credentials in the frontend or the repository.

## Dependency audit (29 Nov 2026)

`npm audit` reports 4 high-severity advisories, all in `@grpc/grpc-js` ≤1.13.5, which
`firebase` → `@firebase/firestore` pulls in (GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4).
Both concern gRPC servers and certificate auth contexts. This app uses Firestore only in
the browser, over WebChannel, and runs no gRPC server. The suggested fix
(`npm audit fix --force`) downgrades firebase to 9.14, so it was not applied. Recheck when
Firebase updates the dependency.
