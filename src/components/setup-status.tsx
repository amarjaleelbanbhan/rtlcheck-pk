"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useGeminiKey } from "@/lib/ai/key-store";
import { useAuth } from "./providers";

interface AiStatus {
  byok: boolean;
  model: string;
  authRequired: boolean;
}

export function SetupStatus() {
  const { configured, status, user, error } = useAuth();
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [aiErr, setAiErr] = useState(false);
  const key = useGeminiKey();

  useEffect(() => {
    fetch("/api/explain", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setAi)
      .catch(() => setAiErr(true));
  }, []);

  const firebase = !configured
    ? "Not configured — local-only mode. Reports stay in this browser."
    : status === "signed-in"
      ? `Connected (${user?.isAnonymous ? "guest session" : (user?.email ?? "signed in")}).`
      : status === "error"
        ? `Error: ${error}`
        : "Connecting…";
  const gemini = aiErr
    ? "Status unavailable."
    : !ai
      ? "Checking…"
      : key
        ? `Your key is set for this session (model ${ai.model}).`
        : "No key. Add your own Gemini key in Settings to enable AI explanations.";

  return (
    <dl className="grid gap-3 text-sm">
      <div>
        <dt className="font-medium">Firebase (history sync)</dt>
        <dd className="text-muted">{firebase}</dd>
      </div>
      <div>
        <dt className="font-medium">Gemini (AI explanations)</dt>
        <dd className="text-muted">
          {gemini}{" "}
          <Link href="/settings#gemini" className="underline">
            Settings
          </Link>
        </dd>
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
