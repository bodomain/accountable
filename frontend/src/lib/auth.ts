import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";

import { setTokenGetter, setUnauthorizedHandler, type AccountableConfig } from "./api";

export const TEST_AUTH_STORAGE_KEY = "accountable-test-auth";
export const TEST_AUTH_NAME = "Test User";
export const TEST_AUTH_EMAIL = "test@example.com";
export const TEST_AUTH_TOKEN = "accountable-test-token";
export const TEST_AUTH_SESSION = {
  name: TEST_AUTH_NAME,
  email: TEST_AUTH_EMAIL,
  token: TEST_AUTH_TOKEN,
};

export type AuthUser = {
  name: string;
  email: string;
  initials: string;
};

export type AuthState = { status: "signed-in"; user: AuthUser } | { status: "signed-out"; user: null };

type TestSession = { name: string; email: string; token: string };

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

let config: AccountableConfig | null = null;
let client: SupabaseClient | null = null;
let currentToken: string | null = null;
let testSession: TestSession | null = null;
let unsubscribeAuth: (() => void) | null = null;
let state: AuthState = { status: "signed-out", user: null };
const listeners = new Set<() => void>();

function setState(next: AuthState) {
  const same =
    state.status === next.status &&
    state.user?.name === next.user?.name &&
    state.user?.email === next.user?.email &&
    state.user?.initials === next.user?.initials;
  if (same) return;
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAuthState(): AuthState {
  return state;
}

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribeAuth, getAuthState, getAuthState);
}

/** The display name from Supabase user metadata, or the email when there isn't one. */
export function displayNameFor(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): string {
  const metadata = user.user_metadata;
  if (metadata) {
    for (const key of ["full_name", "name"]) {
      const value = metadata[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return user.email ?? "";
}

/** The first letters of a display name or email, up to two letters. */
export function initialsFor(name: string): string {
  const words = name
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

function authUser(name: string, email: string): AuthUser {
  return { name, email, initials: initialsFor(name || email) };
}

function userFromSession(session: Session | null): AuthUser | null {
  if (!session?.user) return null;
  const email = session.user.email ?? "";
  return authUser(displayNameFor(session.user), email);
}

function applySession(session: Session | null) {
  currentToken = session?.access_token ?? null;
  const user = userFromSession(session);
  setState(user ? { status: "signed-in", user } : { status: "signed-out", user: null });
}

function readTestSession(): TestSession | null {
  try {
    const raw = localStorage.getItem(TEST_AUTH_STORAGE_KEY);
    if (!raw) return null;
    let parsed: unknown = raw;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // A plain token string is accepted too.
    }
    if (typeof parsed === "string" && /^[\w.-]+$/.test(parsed)) {
      return { name: TEST_AUTH_NAME, email: TEST_AUTH_EMAIL, token: parsed };
    }
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.token !== "string" || !record.token) return null;
    return {
      name: typeof record.name === "string" ? record.name : TEST_AUTH_NAME,
      email: typeof record.email === "string" ? record.email : TEST_AUTH_EMAIL,
      token: record.token,
    };
  } catch {
    return null;
  }
}

function writeTestSession(session: TestSession | null) {
  try {
    if (session) localStorage.setItem(TEST_AUTH_STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(TEST_AUTH_STORAGE_KEY);
  } catch {
    // Storage can be off or full. The session still works until the page is reloaded.
  }
}

function plainAuthError(error: unknown): string {
  const message =
    typeof error === "object" && error !== null && "message" in error ? String(error.message) : String(error ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("failed to fetch") || lower.includes("network") || lower.includes("fetch failed")) {
    return "Can't reach Supabase. Check your internet connection and try again.";
  }
  return "Couldn't sign in. Check your email and password.";
}

async function productionToken(): Promise<string | null> {
  if (!client || state.status !== "signed-in") return null;
  try {
    const { data } = await client.auth.getSession();
    if (data.session?.access_token) {
      currentToken = data.session.access_token;
      return data.session.access_token;
    }
  } catch {
    // Fall through to the last token we saw.
  }
  return currentToken;
}

/** Loads the config's auth mode, restores any saved session and registers with api.ts. */
export async function initAuth(nextConfig: AccountableConfig): Promise<void> {
  if (unsubscribeAuth) {
    unsubscribeAuth();
    unsubscribeAuth = null;
  }
  config = nextConfig;
  currentToken = null;
  testSession = null;
  client = null;
  setState({ status: "signed-out", user: null });

  if (nextConfig.testAuth) {
    setTokenGetter(() => {
      if (state.status !== "signed-in") return null;
      return nextConfig.testToken ?? testSession?.token ?? null;
    });
    setUnauthorizedHandler(() => {
      void signOut();
    });
    testSession = readTestSession();
    if (testSession) {
      currentToken = nextConfig.testToken ?? testSession.token;
      setState({ status: "signed-in", user: authUser(TEST_AUTH_NAME, TEST_AUTH_EMAIL) });
    } else {
      setState({ status: "signed-out", user: null });
    }
    return;
  }

  const { createClient } = await import("@supabase/supabase-js");
  const made = createClient(nextConfig.supabaseUrl, nextConfig.supabasePublishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  client = made;
  setTokenGetter(productionToken);
  setUnauthorizedHandler(() => {
    void signOut();
  });

  const { data } = await made.auth.getSession();
  applySession(data.session);
  const subscribed = made.auth.onAuthStateChange((_event, session) => {
    applySession(session);
  });
  unsubscribeAuth = () => subscribed.data.subscription.unsubscribe();
}

export async function signIn(email: string, password: string): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    throw new AuthError("Enter your email and password.");
  }
  if (!config) throw new AuthError("Sign-in isn't ready yet.");

  if (config.testAuth) {
    const session: TestSession = {
      name: TEST_AUTH_NAME,
      email: TEST_AUTH_EMAIL,
      token: config.testToken ?? TEST_AUTH_TOKEN,
    };
    testSession = session;
    currentToken = session.token;
    writeTestSession(session);
    setState({ status: "signed-in", user: authUser(session.name, session.email) });
    return;
  }

  if (!client) throw new AuthError("Couldn't sign in. Check your email and password.");
  try {
    const { data, error } = await client.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) throw new AuthError(plainAuthError(error));
    if (!data.session) {
      throw new AuthError("Couldn't sign in. Check your email and password.");
    }
    applySession(data.session);
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError(plainAuthError(error));
  }
}

export async function signOut(): Promise<void> {
  const active = client;
  const wasTestAuth = Boolean(config?.testAuth);
  currentToken = null;
  if (wasTestAuth) {
    testSession = null;
    writeTestSession(null);
  }
  setState({ status: "signed-out", user: null });
  if (!wasTestAuth && active) {
    try {
      await active.auth.signOut({ scope: "local" });
    } catch {
      // The local session is already cleared; a network failure doesn't keep the user in.
    }
  }
}

/** Clears the module's state between unit tests. */
export function resetAuth() {
  if (unsubscribeAuth) {
    unsubscribeAuth();
    unsubscribeAuth = null;
  }
  config = null;
  client = null;
  currentToken = null;
  testSession = null;
  setTokenGetter(null);
  setUnauthorizedHandler(null);
  state = { status: "signed-out", user: null };
  listeners.forEach((listener) => listener());
}
