"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut as fbSignOut,
  type Auth,
  type User,
} from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { firebaseConfig, isFirebaseConfigured } from "./config";

let app: FirebaseApp | null = null;

function ensureApp(): FirebaseApp {
  if (!isFirebaseConfigured()) throw new Error("Firebase is not configured");
  app ??= getApps()[0] ?? initializeApp(firebaseConfig);
  return app;
}

export function firebaseAuth(): Auth {
  return getAuth(ensureApp());
}

export function firestore(): Firestore {
  return getFirestore(ensureApp());
}

export function watchAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(firebaseAuth(), cb);
}

export async function signInGuest(): Promise<User> {
  const cred = await signInAnonymously(firebaseAuth());
  return cred.user;
}

/**
 * Upgrade a guest to Google, keeping its uid and saved reports. If that
 * Google account already exists, sign into it instead (guest reports stay
 * with the old anonymous uid and are not merged).
 */
export async function signInWithGoogle(): Promise<{ user: User; merged: boolean }> {
  const auth = firebaseAuth();
  const provider = new GoogleAuthProvider();
  if (auth.currentUser?.isAnonymous) {
    try {
      const cred = await linkWithPopup(auth.currentUser, provider);
      return { user: cred.user, merged: true };
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== "auth/credential-already-in-use" && code !== "auth/email-already-in-use") throw err;
    }
  }
  const cred = await signInWithPopup(auth, provider);
  return { user: cred.user, merged: false };
}

export async function signOut(): Promise<void> {
  await fbSignOut(firebaseAuth());
}

export async function idToken(): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  const user = firebaseAuth().currentUser;
  return user ? user.getIdToken() : null;
}
