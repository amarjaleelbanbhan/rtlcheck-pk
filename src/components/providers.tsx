"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { applyTheme, useSettings } from "@/lib/settings";

export type AuthStatus = "disabled" | "loading" | "signed-in" | "signed-out" | "error";

interface AuthState {
  configured: boolean;
  status: AuthStatus;
  user: User | null;
  error: string | null;
  signInGoogle: () => Promise<void>;
  signInGuest: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside Providers");
  return ctx;
}

function message(err: unknown): string {
  const code = (err as { code?: string }).code;
  if (code === "auth/operation-not-allowed")
    return "This sign-in method is not enabled in the Firebase console (Authentication → Sign-in method).";
  if (code === "auth/popup-closed-by-user") return "Sign-in popup was closed.";
  if (code === "auth/unauthorized-domain")
    return "This domain is not authorised in Firebase (Authentication → Settings → Authorized domains).";
  return err instanceof Error ? err.message : String(err);
}

export function Providers({ children }: { children: ReactNode }) {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(configured ? "loading" : "disabled");
  const [error, setError] = useState<string | null>(null);
  const settings = useSettings();

  useEffect(() => {
    applyTheme(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (!configured) return;
    let unsub = () => {};
    let cancelled = false;
    import("@/lib/firebase/client")
      .then(({ watchAuth, signInGuest }) => {
        if (cancelled) return;
        unsub = watchAuth(async (u) => {
          if (u) {
            setUser(u);
            setStatus("signed-in");
            return;
          }
          setUser(null);
          // Guest session so imports can be saved without onboarding.
          try {
            await signInGuest();
          } catch (err) {
            setStatus("error");
            setError(message(err));
          }
        });
      })
      .catch((err) => {
        setStatus("error");
        setError(message(err));
      });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [configured]);

  const signInGoogle = useCallback(async () => {
    setError(null);
    try {
      const { signInWithGoogle } = await import("@/lib/firebase/client");
      await signInWithGoogle();
    } catch (err) {
      setError(message(err));
    }
  }, []);

  const signInGuestCb = useCallback(async () => {
    setError(null);
    try {
      const { signInGuest } = await import("@/lib/firebase/client");
      await signInGuest();
    } catch (err) {
      setStatus("error");
      setError(message(err));
    }
  }, []);

  const signOutCb = useCallback(async () => {
    const { signOut } = await import("@/lib/firebase/client");
    await signOut();
  }, []);

  const value = useMemo(
    () => ({ configured, status, user, error, signInGoogle, signInGuest: signInGuestCb, signOut: signOutCb }),
    [configured, status, user, error, signInGoogle, signInGuestCb, signOutCb],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
