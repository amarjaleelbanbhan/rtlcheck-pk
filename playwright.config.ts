import { defineConfig } from "@playwright/test";

const WEB_PORT = Number(process.env.E2E_WEB_PORT || 3100);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "scanner", testMatch: /scanner\.spec\.ts/ },
    { name: "extension", testMatch: /extension\.spec\.ts/ },
    { name: "web", testMatch: /web\.spec\.ts/, use: { baseURL: `http://127.0.0.1:${WEB_PORT}` } },
  ],
  webServer: [
    {
      command: "node scripts/serve-fixtures.mjs",
      url: "http://127.0.0.1:4173/",
      reuseExistingServer: true,
    },
    ...(process.env.E2E_SKIP_WEB === "1" ? [] : [{
      // Requires `npm run build` first (test:e2e does this).
      command: `npx next start -H 127.0.0.1 -p ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}/`,
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        // Local-only mode (test:e2e also builds with these blank, since
        // NEXT_PUBLIC_* are inlined at build time). Gemini is BYOK and mocked
        // in the browser tests; no real key is used.
        NEXT_PUBLIC_FIREBASE_API_KEY: "",
        NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "",
        NEXT_PUBLIC_FIREBASE_APP_ID: "",
      },
    }]),
  ],
});
