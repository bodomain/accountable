import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getAuthState, initialsFor } from "../lib/auth";
import { MODE_KEY } from "../lib/mode";
import { renderApp, user } from "../test-utils";
import { UserMenu } from "./UserMenu";

const authMock = vi.hoisted(() => ({
  user: null as { name: string; email: string; initials: string } | null,
}));

vi.mock("../lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/auth")>();
  return {
    ...actual,
    useAuth: () => (authMock.user ? { status: "signed-in" as const, user: authMock.user } : actual.useAuth()),
  };
});

const root = document.documentElement;

function button() {
  return screen.getByRole("button", { name: /^Account menu / });
}

function media(initiallyDark: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const query = {
    matches: initiallyDark,
    media: "(prefers-color-scheme: dark)",
    addEventListener: (_event: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_event: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    },
  };
  window.matchMedia = vi.fn(() => query as unknown as MediaQueryList);
  return {
    change(dark: boolean) {
      query.matches = dark;
      listeners.forEach((listener) => listener({ matches: dark } as MediaQueryListEvent));
    },
  };
}

beforeEach(() => {
  authMock.user = null;
});

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe("the user menu button", () => {
  it("shows initials in Sea Green and an Account menu label with the name", () => {
    renderApp(<UserMenu />);
    expect(button().textContent).toBe("TU");
    expect(button().getAttribute("aria-label")).toBe("Account menu Test User");
    expect(button().className).toContain("bg-sea-green");
    expect(button().className).toContain("text-midnight");
  });

  it("uses initials from the display name or email", () => {
    authMock.user = {
      name: "sam@example.com",
      email: "sam@example.com",
      initials: initialsFor("sam@example.com"),
    };
    renderApp(<UserMenu />);
    expect(button().textContent).toBe("SE");
    expect(button().getAttribute("aria-label")).toBe("Account menu sam@example.com");
  });
});

describe("the account menu", () => {
  it("opens with the name, email, theme choices and Sign out", async () => {
    renderApp(<UserMenu />);
    await user().click(button());
    const menu = screen.getByRole("menu");
    expect(within(menu).getByText("Test User")).toBeTruthy();
    expect(within(menu).getByText("test@example.com")).toBeTruthy();
    for (const name of ["Light", "Dark", "System"]) {
      expect(within(menu).getByRole("menuitemradio", { name }).getAttribute("aria-checked")).toBe(
        name === "System" ? "true" : "false",
      );
    }
    expect(within(menu).getByRole("menuitem", { name: "Sign out" })).toBeTruthy();
  });

  it.each([
    ["Light", "light", "light"],
    ["Dark", "dark", "dark"],
    ["System", "system", "light"],
  ] as const)("saves %s, shows it and closes the menu", async (label, saved, mode) => {
    renderApp(<UserMenu />);
    await user().click(button());
    await user().click(screen.getByRole("menuitemradio", { name: label }));
    expect(localStorage.getItem(MODE_KEY)).toBe(saved);
    expect(root.dataset.mode).toBe(mode);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button());

    await user().click(button());
    expect(screen.getByRole("menuitemradio", { name: label }).getAttribute("aria-checked")).toBe("true");
  });

  it("follows the device while System is chosen", async () => {
    const fake = media(false);
    renderApp(<UserMenu />);
    await user().click(button());
    await user().click(screen.getByRole("menuitemradio", { name: "System" }));
    expect(root.dataset.mode).toBe("light");

    fake.change(true);
    await waitFor(() => expect(root.dataset.mode).toBe("dark"));
    fake.change(false);
    await waitFor(() => expect(root.dataset.mode).toBe("light"));
  });

  it("signs out and clears the saved session", async () => {
    renderApp(<UserMenu />);
    await user().click(button());
    await user().click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(getAuthState().status).toBe("signed-out"));
    expect(localStorage.getItem("accountable-test-auth")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Account menu / })).toBeNull();
  });

  it("works by keyboard: opens with Enter, moves with arrows and closes on Escape", async () => {
    renderApp(<UserMenu />);
    button().focus();
    const keyboard = user();
    await keyboard.keyboard("{Enter}");
    const light = await screen.findByRole("menuitemradio", { name: "Light" });
    await waitFor(() => expect(document.activeElement).toBe(light));
    await keyboard.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitemradio", { name: "Dark" }));
    await keyboard.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(light);
    await keyboard.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it("closes when clicking outside", async () => {
    renderApp(<UserMenu />);
    await user().click(button());
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
