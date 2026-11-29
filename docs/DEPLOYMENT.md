# Deployment

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Famarjaleelbanbhan%2Frtlcheck-pk&project-name=rtlcheck-pk&repository-name=rtlcheck-pk&env=NEXT_PUBLIC_FIREBASE_API_KEY%2CNEXT_PUBLIC_FIREBASE_AUTH_DOMAIN%2CNEXT_PUBLIC_FIREBASE_PROJECT_ID%2CNEXT_PUBLIC_FIREBASE_APP_ID&envDescription=Firebase%20Web%20app%20config%20%28public%20identifiers%2C%20not%20secrets%29%20from%20Firebase%20console%20%3E%20Project%20settings%20%3E%20General%20%3E%20Your%20apps.%20No%20Gemini%20key%3A%20users%20bring%20their%20own%20in%20Settings.&envLink=https%3A%2F%2Fgithub.com%2Famarjaleelbanbhan%2Frtlcheck-pk%2Fblob%2Fmain%2Fdocs%2FDEPLOYMENT.md%23firebase-values&envDefaults=%7B%22NEXT_PUBLIC_FIREBASE_PROJECT_ID%22%3A%22rtlcheck-pk%22%2C%22NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN%22%3A%22rtlcheck-pk.firebaseapp.com%22%7D)

This guide covers deploying RTLCheck PK to Vercel, configuring Firebase, and distributing the Chrome extension.
Each step is labelled:

- **AUTOMATIC**: happens without you doing anything.
- **YOUR ACCOUNT**: needs you to sign in or authorize a service. Nobody else can do it for you.
- **MANUAL CONFIG**: a one-time setting in a web console.

## 1. Architecture (deployment view)

```
GitHub (main) ──push──► Vercel build: npm install → prebuild (build + zip extension, copy fixture reports) → next build
                                   │
                                   ▼
             https://<project>.vercel.app
               ├─ static pages (/, /dashboard, /report, /settings …)  — reports render in the browser
               ├─ /downloads/rtlcheck-pk-extension.zip               — built from this commit
               ├─ /api/explain, /api/gemini/test                       — Gemini proxy, user's own key per request
               └─ browser ──► Firebase Auth (anonymous) + Firestore users/{uid}/reports/{reportId}
```

There is no shared Gemini key and no server-side database credential. The only Vercel environment variables are
the four public Firebase web-config values (plus an optional `GEMINI_MODEL`).

## 2. Local development (WSL)

Work in the WSL Linux filesystem (`~/projects/rtlcheck-pk`):

```bash
npm ci
npm run dev          # http://localhost:3000 (reads .env.local)
```

`.env.local` holds the four Firebase values. It is gitignored. Copy `.env.example` to create it.

**Avoid `/mnt/c` or `/mnt/d` for development.** WSL reaches Windows drives through 9p, which is much slower for
Node tooling. Measured on this machine (29 Nov 2026), same commit:

| Command | WSL ext4 | `/mnt/d` |
|---|---|---|
| `npm ci` | not measured | 12 min 56 s |
| `npm run lint` | 9.3 s | 155.6 s |
| `npm run typecheck` | 6.3 s | 39–56 s |
| `npm run test` (80 tests) | 7.9 s | 269–296 s |

On `/mnt/d` one E2E test also hit Playwright's 5 s UI timeout. To load the extension from Windows, copy only the
built extension folder to a Windows drive (see §9).

## 3. Firebase project configuration

Project ID `rtlcheck-pk`, Firestore database `(default)`. `.firebaserc` sets `rtlcheck-pk` as the default
project, and `firebase.json` points at `firebase/firestore.rules`.

### <a id="firebase-values"></a>Where the four values come from

Firebase console → ⚙ **Project settings** → **General** → **Your apps** → the Web app → **SDK setup and
configuration** → **Config**:

| Variable | Config field | Value for this project |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | `apiKey` | starts with `AIza…` (copy from the console) |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` | `rtlcheck-pk.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `projectId` | `rtlcheck-pk` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `appId` | `1:…:web:…` (copy from the console) |

These identify the project and ship to every browser. They are not secrets; Firestore rules and Auth enforce
access. `storageBucket`, `messagingSenderId` and `measurementId` are not used. Analytics is not enabled.
`NEXT_PUBLIC_*` values are compiled into the build, so **redeploy after changing them**.

## 4. Anonymous authentication — MANUAL CONFIG (once)

Firebase console → **Authentication** → **Sign-in method** → **Anonymous** → Enable → Save.
Then **Authentication → Settings → Authorized domains** → add your Vercel domain (e.g. `rtlcheck-pk.vercel.app`).
Google sign-in is optional and currently not enabled. The Settings page shows a clear error if someone tries it.

## 5. Firestore security rules — YOUR ACCOUNT (once, and after rule changes)

`firebase/firestore.rules` allows only `users/{uid}/reports/{reportId}`:

| Operation | Allowed when |
|---|---|
| read (get/list) | signed in (anonymous or Google) **and** `uid` matches the path |
| create | as above **and** the document has exactly the app's 9 fields with valid types and sizes, `schemaVersion == 1`, payload ≤ 900 000 chars, `importedAt == request.time` |
| delete | owner only |
| update | never (reports are immutable) |
| anything else | denied (catch-all `allow read, write: if false`) |

Deploy (needs your Google login; never share tokens):

```bash
npx firebase-tools login                       # opens a browser; on WSL use: npx firebase-tools login --no-localhost
npx firebase-tools deploy --only firestore:rules --project rtlcheck-pk
```

Or paste the file into Firebase console → Firestore Database → **Rules** → **Publish**.
Check it afterwards in the console's **Rules Playground**:

| Simulation | Expected |
|---|---|
| `get /users/uidA/reports/abcdefgh-1`, unauthenticated | Denied |
| same, authenticated as `uidB` | Denied |
| same, authenticated as `uidA` (provider: anonymous) | Allowed |
| `update` as `uidA` | Denied |
| `get /anything/else` as `uidA` | Denied |

## 6. Gemini BYOK for end users — nothing to deploy

There is **no `GEMINI_API_KEY`** in Vercel. Each user opens **Settings → Gemini API key**, pastes their own key from
https://aistudio.google.com/apikey and clicks **Test connection**. The key stays in that browser tab's
`sessionStorage`. It is sent in a header only for Test connection and Explain, used for that one request and
never stored. Usage counts against the user's own Google quota. Without a key, everything except AI explanations
works. Details: README §10.

Optional, non-secret: `GEMINI_MODEL` (default `gemini-3.5-flash-lite`).

## 7. One-click Vercel deployment

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Famarjaleelbanbhan%2Frtlcheck-pk&project-name=rtlcheck-pk&repository-name=rtlcheck-pk&env=NEXT_PUBLIC_FIREBASE_API_KEY%2CNEXT_PUBLIC_FIREBASE_AUTH_DOMAIN%2CNEXT_PUBLIC_FIREBASE_PROJECT_ID%2CNEXT_PUBLIC_FIREBASE_APP_ID&envDescription=Firebase%20Web%20app%20config%20%28public%20identifiers%2C%20not%20secrets%29%20from%20Firebase%20console%20%3E%20Project%20settings%20%3E%20General%20%3E%20Your%20apps.%20No%20Gemini%20key%3A%20users%20bring%20their%20own%20in%20Settings.&envLink=https%3A%2F%2Fgithub.com%2Famarjaleelbanbhan%2Frtlcheck-pk%2Fblob%2Fmain%2Fdocs%2FDEPLOYMENT.md%23firebase-values&envDefaults=%7B%22NEXT_PUBLIC_FIREBASE_PROJECT_ID%22%3A%22rtlcheck-pk%22%2C%22NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN%22%3A%22rtlcheck-pk.firebaseapp.com%22%7D)

What the button does:

1. **YOUR ACCOUNT**: sign in to Vercel and authorize GitHub.
2. **AUTOMATIC**: Vercel **creates a new copy of this repository in your GitHub account** (named `rtlcheck-pk`)
   and a Vercel project linked to that copy.
3. **MANUAL CONFIG**: a form asks for the 4 Firebase values. Project ID and auth domain are prefilled with
   `rtlcheck-pk` and `rtlcheck-pk.firebaseapp.com`; paste the API key and app ID. No secrets are in the URL.
4. **AUTOMATIC**: build and first production deployment. Vercel shows the `*.vercel.app` URL.
5. **MANUAL CONFIG**: add that domain to Firebase **Authorized domains** (step 4 above).

The button is meant for people deploying their own instance.

**For the owner's own deployment of `amarjaleelbanbhan/rtlcheck-pk`, import the existing repository instead of
using the button.** Otherwise Vercel would deploy a copy, and pushes to this repository would not reach it:

1. **YOUR ACCOUNT**: https://vercel.com/new → **Import Git Repository** → choose `amarjaleelbanbhan/rtlcheck-pk`
   (install or authorize the Vercel GitHub app for this repo if asked).
2. **AUTOMATIC**: framework detected as Next.js. Build command `npm run build` (runs `prebuild`), default output.
3. **MANUAL CONFIG**: under **Environment Variables** add the 4 `NEXT_PUBLIC_FIREBASE_*` values (Production and
   Preview). Do not add `GEMINI_API_KEY`.
4. Click **Deploy**.

CLI alternative (after `vercel login`, which needs your account):

```bash
cd ~/projects/rtlcheck-pk
vercel link --repo                    # link to the GitHub repo / existing project
for v in NEXT_PUBLIC_FIREBASE_API_KEY NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN NEXT_PUBLIC_FIREBASE_PROJECT_ID NEXT_PUBLIC_FIREBASE_APP_ID; do
  vercel env add "$v" production      # prompts for the value; nothing is echoed into shell history
done
vercel --prod
```

## 8. Automatic GitHub deployments — AUTOMATIC after the import

Once the project is connected to the GitHub repository (import or button):

- **Production**: every push or merge to `main` triggers a production deployment. Vercel picks `main` as the
  production branch by default; check it in Project → Settings → Environments → Production → **Branch Tracking**.
- **Previews**: pushes to any other branch and pull requests get their own preview URL (built with Preview
  environment variables, so add the Firebase values to Preview too, plus the preview domain to Firebase
  Authorized domains if you want sign-in there).
- **Failed builds**: shown as failed in the Vercel dashboard, as a red ✗ check on the GitHub commit or PR, and by
  email/notification per your Vercel settings. The previous production deployment stays live.
- **Environment variables** live in Vercel project settings only, never in the repository. Only `NEXT_PUBLIC_*`
  values reach the browser, and those are public by design.

## 9. Chrome extension download and installation

Every build produces the extension from the same commit (**AUTOMATIC**):

- `dist/rtlcheck-pk-extension-v0.1.0.zip` locally (`npm run package:extension`)
- `https://<your-domain>/downloads/rtlcheck-pk-extension.zip` on the deployed site. Its "Open dashboard" button
  points at the production domain (`VERCEL_PROJECT_PRODUCTION_URL`).

Install (not published on the Chrome Web Store):

1. Download the ZIP.
2. Extract it.
3. Open `chrome://extensions`.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the extracted extension directory (the folder that contains `manifest.json`).

Permissions: `activeTab` and `scripting` only. It scans only the current tab, and only after you click **Scan current page**.

## 10. Production troubleshooting

| Symptom | Cause / fix |
|---|---|
| Header shows "Local-only mode" in production | Firebase env vars missing at **build** time. Add them in Vercel, then **Redeploy**. |
| "Firebase error: … operation-not-allowed" | Anonymous sign-in not enabled (§4). |
| "auth/unauthorized-domain" | Add the Vercel domain to Firebase Authorized domains. |
| Save to Firebase → permission denied | Rules not deployed (§5), or the report is already saved (reports are immutable; delete the cloud copy first). |
| AI: "Add your own Gemini API key…" | Expected. Each user adds a key in Settings. |
| AI: "Sign in … to use AI features" (401) | No Firebase ID token. Reload so the guest session starts, and check §4. |
| Test connection: invalid key / permission denied / quota | Message names the cause; fix it in Google AI Studio for that user's key. |
| Build fails on Vercel | Open the deployment's **Build Logs**. Run `npm run build` locally to reproduce. |
| `/downloads/rtlcheck-pk-extension.zip` 404 | The `prebuild` step did not run. Make sure the build command is `npm run build`. |
