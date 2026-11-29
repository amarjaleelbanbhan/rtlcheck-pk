"use client";

import { useState } from "react";
import type { AiLanguage } from "@/lib/ai/schema";
import { updateSettings, useSettings, type Settings } from "@/lib/settings";
import { clearLocal } from "@/lib/storage/local";
import { GeminiKeySettings } from "./gemini-key-settings";
import { useAuth } from "./providers";
import { Button, Notice, Panel } from "./ui";

export function SettingsView() {
  const s = useSettings();
  const { configured, status, user, error, signInGoogle, signInGuest, signOut } = useAuth();
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  async function wipeLocal() {
    if (!confirm("Delete all reports stored in this browser? This cannot be undone.")) return;
    try {
      await clearLocal();
      setMsg({ tone: "info", text: "All local reports deleted." });
    } catch (e) {
      setMsg({ tone: "error", text: `Could not delete: ${e instanceof Error ? e.message : e}` });
    }
  }

  async function wipeCloud() {
    if (!user || !confirm("Delete all reports saved in your Firebase account? This cannot be undone.")) return;
    try {
      const { deleteAllCloudReports } = await import("@/lib/firebase/reports");
      const n = await deleteAllCloudReports(user.uid);
      setMsg({ tone: "info", text: `Deleted ${n} Firebase report(s).` });
    } catch (e) {
      setMsg({ tone: "error", text: `Could not delete: ${e instanceof Error ? e.message : e}` });
    }
  }

  const radio = "flex items-center gap-2 text-sm";
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>

      <div className="grid gap-6 md:grid-cols-2">
        <GeminiKeySettings />
        <Panel title="Appearance" id="appearance">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm text-muted">Theme</legend>
            {(["system", "light", "dark"] as Settings["theme"][]).map((t) => (
              <label key={t} className={radio}>
                <input
                  type="radio"
                  name="theme"
                  value={t}
                  checked={s.theme === t}
                  onChange={() => updateSettings({ theme: t })}
                />
                {t === "system" ? "Match system" : t[0].toUpperCase() + t.slice(1)}
              </label>
            ))}
          </fieldset>
        </Panel>

        <Panel title="Explanation language" id="language">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm text-muted">Default language for Gemini explanations</legend>
            {(
              [
                ["en", "English"],
                ["ur", "Urdu (اردو)"],
                ["both", "English + Urdu"],
              ] as [AiLanguage, string][]
            ).map(([v, l]) => (
              <label key={v} className={radio}>
                <input
                  type="radio"
                  name="ai-lang"
                  value={v}
                  checked={s.aiLanguage === v}
                  onChange={() => updateSettings({ aiLanguage: v })}
                />
                {l}
              </label>
            ))}
          </fieldset>
        </Panel>

        <Panel title="Privacy and AI consent" id="privacy">
          <div className="space-y-3 text-sm">
            <p>
              Gemini is used only when you click <em>Explain with Gemini</em> on a finding. The request contains that
              finding&apos;s rule, status, text, up to 5 selectors/evidence snippets and the page lang/dir — never the URL, title,
              cookies, form values or page content.
            </p>
            <p className="text-muted">
              Free-tier Gemini API: Google states submitted content and responses are used to improve its products and may be read
              by human reviewers. Paid-tier terms differ. Requests use your own key and quota. RTLCheck PK itself stores no AI
              requests and no key.
            </p>
            <p>
              Status:{" "}
              <strong>{s.aiConsentAt ? `consent given ${new Date(s.aiConsentAt).toLocaleString()}` : "no consent"}</strong>
            </p>
            {s.aiConsentAt ? (
              <Button variant="danger" onClick={() => updateSettings({ aiConsentAt: null })}>
                Revoke AI consent
              </Button>
            ) : (
              <p className="text-muted">You will be asked on a finding page before anything is sent.</p>
            )}
          </div>
        </Panel>

        <Panel title="Account and data" id="account">
          <div className="space-y-3 text-sm">
            {!configured ? (
              <Notice>
                Local-only mode: Firebase is not configured for this deployment, so there is no account. Reports live in this
                browser&apos;s IndexedDB.
              </Notice>
            ) : (
              <>
                <p>
                  {status === "signed-in" && user
                    ? user.isAnonymous
                      ? "Signed in as a guest (anonymous Firebase account). Guest data is lost if you sign out or clear site data."
                      : `Signed in with Google as ${user.email ?? user.uid}.`
                    : status === "loading"
                      ? "Connecting to Firebase…"
                      : "Not signed in."}
                </p>
                {error && <Notice tone="error">{error}</Notice>}
                <div className="flex flex-wrap gap-2">
                  {(!user || user.isAnonymous) && (
                    <Button variant="primary" onClick={signInGoogle}>
                      {user?.isAnonymous ? "Upgrade guest to Google account" : "Sign in with Google"}
                    </Button>
                  )}
                  {!user && <Button onClick={signInGuest}>Continue as guest</Button>}
                  {user && <Button onClick={signOut}>Sign out</Button>}
                  {user && (
                    <Button variant="danger" onClick={wipeCloud}>
                      Delete my Firebase reports
                    </Button>
                  )}
                </div>
              </>
            )}
            <div className="border-t border-line pt-3">
              <Button variant="danger" onClick={wipeLocal}>
                Delete all reports in this browser
              </Button>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
