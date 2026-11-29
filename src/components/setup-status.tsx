"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "./providers";

interface AiStatus {
  aiConfigured: boolean;
  model: string | null;
  authRequired: boolean;
  authConfigured: boolean;
}

export function SetupStatus() {
  const { configured, status, user, error } = useAuth();
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [aiErr, setAiErr] = useState(false);

  useEffect(() => {
    fetch("/api/explain", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setAi)
      .catch(() => setAiErr(true));
  }, []);

  const firebase = !configured
    ? "Not configured — local-only mode. Reports stay in this browser."
    : status === "signed-in"
      ? `Connected (${user?.isAnonymous ? "guest session" : user?.email ?? "signed in"}).`
      : status === "error"
        ? `Error: ${error}`
        : "Connecting…";
  const gemini = aiErr
    ? "Status unavailable."
    : !ai
      ? "Checking…"
      : ai.aiConfigured
        ? `Configured (${ai.model}).${ai.authRequired && !ai.authConfigured ? " Requires Firebase Auth, which is not configured." : ""}`
        : "Not configured — built-in explanations only.";

  return (
    <dl className="grid gap-3 text-sm">
      <div>
        <dt className="font-medium">Firebase (history sync)</dt>
        <dd className="text-muted">{firebase}</dd>
      </div>
      <div>
        <dt className="font-medium">Gemini (AI explanations)</dt>
        <dd className="text-muted">{gemini}</dd>
      </div>
      <div>
        <dt className="font-medium">Chrome extension</dt>
        <dd className="text-muted">
          <a href="/downloads/rtlcheck-pk-extension.zip" className="underline" download>
            Download ZIP
          </a>{" "}
          → chrome://extensions → Developer mode → Load unpacked.{" "}
          <Link href="/#install" className="underline">
            Steps
          </Link>
        </dd>
      </div>
    </dl>
  );
}
