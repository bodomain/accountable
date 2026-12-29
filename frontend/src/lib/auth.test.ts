import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  AuthError,
  TEST_AUTH_EMAIL,
  TEST_AUTH_NAME,
  TEST_AUTH_SESSION,
  TEST_AUTH_STORAGE_KEY,
  TEST_AUTH_TOKEN,
  displayNameFor,
  getAuthState,
  initAuth,
  initialsFor,
  resetAuth,
  signIn,
  signOut,
  subscribeAuth,
} from "./auth";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));

const TEST_CONFIG = {
  supabaseUrl: "",
  supabasePublishableKey: "",
  testAuth: true,
  testToken: TEST_AUTH_TOKEN,
};

const PRODUCTION_CONFIG = {
  supabaseUrl: "https://project.supabase.co",
  supabasePublishableKey: "sb_publishable_test",
  testAuth: false,
};

type Session = {
  access_token: string;
  user: { email?: string; user_metadata?: Record<string, unknown> };
};

function fakeClient(session: Session | null = null) {
  let current = session;
  let changeListener: ((event: string, next: Session | null) => void) | null = null;
  const unsubscribe = vi.fn();
  return {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: current }, error: null })),
      signInWithPassword: vi.fn(async ({ email }: { email: string; password: string }) => {
        current = {
          access_token: "signed-in-token",
          user: { email, user_metadata: { full_name: "Sam Carter" } },
        };
        return { data: { session: current, user: current.user }, error: null };
      }),
      signOut: vi.fn(async () => {
        current = null;
        changeListener?.("SIGNED_OUT", null);
        return { error: null };
      }),
      onAuthStateChange: vi.fn((listener: (event: string, next: Session | null) => void) => {
        changeListener = listener;
        return { data: { subscription: { unsubscribe } } };
      }),
    },
    change: (next: Session | null) => changeListener?.("TOKEN_REFRESHED", next),
    unsubscribe,
  };
}

beforeEach(() => {
  resetAuth();
  vi.mocked(createClient).mockReset();
});

describe("test-only auth mode", () => {
  it("starts signed out without constructing a Supabase client or making a request", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    localStorage.removeItem(TEST_AUTH_STORAGE_KEY);
    await initAuth(TEST_CONFIG);
    expect(createClient).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getAuthState()).toEqual({ status: "signed-out", user: null });
  });

  it("signs in with any non-empty email and password, remembering the fixed test session", async () => {
    localStorage.removeItem(TEST_AUTH_STORAGE_KEY);
    await initAuth(TEST_CONFIG);
    await signIn("anyone@example.com", "any-password");
    expect(getAuthState()).toEqual({
      status: "signed-in",
      user: { name: TEST_AUTH_NAME, email: TEST_AUTH_EMAIL, initials: "TU" },
    });
    const saved = JSON.parse(localStorage.getItem(TEST_AUTH_STORAGE_KEY)!);
    expect(saved).toMatchObject({ name: TEST_AUTH_NAME, email: TEST_AUTH_EMAIL, token: TEST_AUTH_TOKEN });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("refuses blank email or password", async () => {
    localStorage.removeItem(TEST_AUTH_STORAGE_KEY);
    await initAuth(TEST_CONFIG);
    await expect(signIn("  ", "password")).rejects.toBeInstanceOf(AuthError);
    await expect(signIn("person@example.com", "")).rejects.toBeInstanceOf(AuthError);
    expect(getAuthState().status).toBe("signed-out");
  });

  it("restores a saved test session on a reload", async () => {
    localStorage.setItem(TEST_AUTH_STORAGE_KEY, JSON.stringify(TEST_AUTH_SESSION));
    await initAuth(TEST_CONFIG);
    expect(getAuthState()).toEqual({
      status: "signed-in",
      user: { name: TEST_AUTH_NAME, email: TEST_AUTH_EMAIL, initials: "TU" },
    });
  });

  it("signs out and clears the saved test session", async () => {
    localStorage.setItem(TEST_AUTH_STORAGE_KEY, JSON.stringify(TEST_AUTH_SESSION));
    await initAuth(TEST_CONFIG);
    await signOut();
    expect(getAuthState().status).toBe("signed-out");
    expect(localStorage.getItem(TEST_AUTH_STORAGE_KEY)).toBeNull();
  });

  it("survives storage that can't be read or written", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("off", "SecurityError");
    });
    await initAuth(TEST_CONFIG);
    expect(getAuthState().status).toBe("signed-out");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("off", "SecurityError");
    });
    await signIn("anyone@example.com", "password");
    expect(getAuthState().status).toBe("signed-in");
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("off", "SecurityError");
    });
    await signOut();
    expect(getAuthState().status).toBe("signed-out");
  });

  it("ignores an unreadable saved session", async () => {
    localStorage.setItem(TEST_AUTH_STORAGE_KEY, "{not json");
    await initAuth(TEST_CONFIG);
    expect(getAuthState().status).toBe("signed-out");
  });
});

describe("production Supabase auth", () => {
  it("creates the client from config, restores a saved session and registers with api", async () => {
    const client = fakeClient({
      access_token: "saved-token",
      user: { email: "sam@example.com", user_metadata: { full_name: "Sam Carter" } },
    });
    vi.mocked(createClient).mockReturnValue(client as never);
    await initAuth(PRODUCTION_CONFIG);
    expect(createClient).toHaveBeenCalledWith(
      PRODUCTION_CONFIG.supabaseUrl,
      PRODUCTION_CONFIG.supabasePublishableKey,
      expect.objectContaining({ auth: expect.objectContaining({ persistSession: true }) }),
    );
    expect(getAuthState()).toEqual({
      status: "signed-in",
      user: { name: "Sam Carter", email: "sam@example.com", initials: "SC" },
    });

    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async () => new Response("{}", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { api } = await import("./api");
    await api("/meta");
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer saved-token" });
  });

  it("signs in with email and password", async () => {
    const client = fakeClient();
    vi.mocked(createClient).mockReturnValue(client as never);
    await initAuth(PRODUCTION_CONFIG);
    await signIn(" sam@example.com ", "secret");
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({ email: "sam@example.com", password: "secret" });
    expect(getAuthState()).toEqual({
      status: "signed-in",
      user: { name: "Sam Carter", email: "sam@example.com", initials: "SC" },
    });
  });

  it.each([
    [{ message: "Invalid login credentials" }, "Couldn't sign in. Check your email and password."],
    [{ message: "Failed to fetch" }, "Can't reach Supabase. Check your internet connection and try again."],
    [{ message: "Something unexpected" }, "Couldn't sign in. Check your email and password."],
  ])("shows a plain error for %o", async (error, expected) => {
    const client = fakeClient();
    client.auth.signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error } as never);
    vi.mocked(createClient).mockReturnValue(client as never);
    await initAuth(PRODUCTION_CONFIG);
    await expect(signIn("sam@example.com", "wrong")).rejects.toThrow(expected);
    expect(getAuthState().status).toBe("signed-out");
  });

  it("signs out and clears the Supabase session", async () => {
    const client = fakeClient({
      access_token: "saved-token",
      user: { email: "sam@example.com", user_metadata: {} },
    });
    vi.mocked(createClient).mockReturnValue(client as never);
    await initAuth(PRODUCTION_CONFIG);
    await signOut();
    expect(client.auth.signOut).toHaveBeenCalledOnce();
    expect(getAuthState().status).toBe("signed-out");
  });

  it("signs out when the backend answers 401", async () => {
    const client = fakeClient({
      access_token: "expired-token",
      user: { email: "sam@example.com", user_metadata: {} },
    });
    vi.mocked(createClient).mockReturnValue(client as never);
    await initAuth(PRODUCTION_CONFIG);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail: "Sign in." }), { status: 401 })),
    );
    const { api } = await import("./api");
    await expect(api("/meta")).rejects.toMatchObject({ kind: "unauthorized" });
    expect(getAuthState().status).toBe("signed-out");
    expect(client.auth.signOut).toHaveBeenCalledOnce();
  });

  it("follows auth state changes and unsubscribes when reset", async () => {
    const client = fakeClient();
    vi.mocked(createClient).mockReturnValue(client as never);
    await initAuth(PRODUCTION_CONFIG);
    expect(getAuthState().status).toBe("signed-out");

    client.change({
      access_token: "refresh-token",
      user: { email: "sam@example.com", user_metadata: { name: "Sam" } },
    });
    expect(getAuthState()).toEqual({
      status: "signed-in",
      user: { name: "Sam", email: "sam@example.com", initials: "S" },
    });
    client.change(null);
    expect(getAuthState().status).toBe("signed-out");
    resetAuth();
    expect(client.unsubscribe).toHaveBeenCalledOnce();
  });

  it("notifies subscribers when auth changes", async () => {
    localStorage.removeItem(TEST_AUTH_STORAGE_KEY);
    await initAuth(TEST_CONFIG);
    const listener = vi.fn();
    const stop = subscribeAuth(listener);
    await signIn("a@b.c", "pw");
    await signOut();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe("display names and initials", () => {
  it("takes the display name from metadata, then the email", () => {
    expect(displayNameFor({ email: "sam@example.com", user_metadata: { full_name: "Sam Carter" } })).toBe("Sam Carter");
    expect(displayNameFor({ email: "sam@example.com", user_metadata: { name: "Sam" } })).toBe("Sam");
    expect(displayNameFor({ email: "sam@example.com", user_metadata: { full_name: "  ", name: "Sam" } })).toBe("Sam");
    expect(displayNameFor({ email: "sam@example.com", user_metadata: { full_name: 3 } })).toBe("sam@example.com");
    expect(displayNameFor({ email: "sam@example.com", user_metadata: null })).toBe("sam@example.com");
  });

  it.each([
    ["Test User", "TU"],
    ["Sam Carter", "SC"],
    ["Sam", "S"],
    ["test@example.com", "TE"],
    ["sam.carter@example.com", "SC"],
    ["  ", ""],
  ])("makes initials %j from %j", (name, expected) => {
    expect(initialsFor(name)).toBe(expected);
  });
});
