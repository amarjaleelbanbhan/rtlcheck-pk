# Architecture

```
 Chrome (user's tab)                          RTLCheck PK web app (Next.js on Vercel)
┌──────────────────────────────┐             ┌──────────────────────────────────────────┐
│ popup.html / popup.js        │  JSON file  │ /dashboard  import → Zod validate         │
│  click "Scan" ──────────────►│  or paste   │      │                                    │
│ chrome.scripting.executeScript├───────────►│      ▼                                    │
│  scanner.js (isolated world) │             │ IndexedDB (local)  ──opt-in──► Firestore  │
│   axe-core 4.14 + PK rules   │             │ /report /report/finding  (client render)  │
│   → Report v1 (Zod-checked)  │             │      │ consent + Firebase ID token         │
└──────────────────────────────┘             │      ▼                                    │
                                             │ POST /api/explain ──► Gemini (user's key)│
                                             └──────────────────────────────────────────┘
```

## Code layout

| Path | Purpose |
|---|---|
| `src/lib/audit/` | Shared engine: `schema.ts` (Zod v1), `migrate.ts` (import + version handling), `scan.ts` (axe + rules → report), `axe-map.ts`, `rules/*`, `registry.ts`, `sanitize.ts`, `script.ts`, `dom.ts` |
| `src/extension/` | Popup and injected scanner entry (bundled by esbuild) |
| `extension/static/` | Popup HTML/CSS and icons |
| `scripts/` | Extension build/package, fixture server, `prepare-public.mjs` (runs before `next build`) |
| `src/app/` | Pages and `api/explain/route.ts` |
| `src/lib/ai/` | Gemini client (server, per-request user key), BYOK session key store (`key-store.ts`), request/response schemas, deterministic fallback |
| `src/lib/firebase/` | Client SDK init, auth helpers, Firestore report CRUD |
| `src/lib/storage/local.ts` | IndexedDB store, re-validates on every read |
| `src/lib/server/` | ID-token verification, in-memory rate limiter |
| `firebase/firestore.rules` | Owner-only, field-validated rules |
| `fixtures/pages/` | Test pages; `fixtures/reports/` real scanner output on them |

The engine is one TypeScript module used by both the extension bundle and the web
app, so both validate against the same schema.

## Decisions

- **No monorepo tooling.** One package, and esbuild builds the extension from the same sources.
- **Report pages render on the client.** Reports live in IndexedDB or user-scoped Firestore,
  so the server never sees report contents. Only the explain API runs on the server.
- **Query-string routes** (`/report?id=&store=`) instead of dynamic segments. These pages
  are static shells and work the same with Cache Components on.
- **Firestore document = metadata + compacted JSON string payload** (≤900 000 chars). Rules can
  check the size, and the client re-validates the payload with Zod when it reads it.
- **Immutable cloud reports.** The rules deny update. Re-saving means delete then create.
- **ID-token verification with project ID only.** `jose` verifies the RS256 signature against Google's
  securetoken JWKS and checks `iss`, `aud`, `exp`, `iat`, `auth_time` and `sub`. No service account is needed.
  (firebase-admin was removed: it failed to load in the Vercel runtime.)
- **BYOK Gemini.** There is no shared key. The user's key lives in `sessionStorage`. It is sent in the
  `X-Gemini-Api-Key` header to `/api/explain` or `/api/gemini/test`, which build a Gemini client for that one request.
- **Extension permissions:** `activeTab` + `scripting`. No host permissions, no content scripts,
  no background worker in production.

## Report schema v1 (summary)

`schemaVersion, reportId, tool{name,version,axeVersion}, scan{method,startedAt,durationMs},
page{url (no query/fragment), title, lang, dir, computedDir, viewport}, axe{violations,
incomplete, passes[{ruleId,nodeCount}], inapplicable}, custom[Finding], manualReview[], notes[]`.

Finding: `id (stable hash), ruleId, source (axe|rtlcheck), status (failed|potential|manual|
passed|not_assessed), severity, title, description, wcag[], tags[], references[https only],
nodes[{selector, html (sanitized opening tag), summary}], nodeCount, evidence[], remediation,
manualVerification`.

All strings and arrays have upper bounds. Imported files must be 2 MB or less. Newer schema
versions are rejected. Older ones go through the `MIGRATIONS` table in `migrate.ts`.
