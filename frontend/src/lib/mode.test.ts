import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MODE_KEY, applyTheme, resetTheme, resolveTheme, savedTheme, setTheme, useTheme, type Theme } from "./mode";

const root = document.documentElement;
const html = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../index.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];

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
    addListener: (listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
    removeListener: (listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
  };
  window.matchMedia = vi.fn(() => query as unknown as MediaQueryList);
  return {
    query,
    change(dark: boolean) {
      query.matches = dark;
      listeners.forEach((listener) => listener({ matches: dark } as MediaQueryListEvent));
    },
    listeners,
  };
}

function storageRefuses(method: "getItem" | "setItem") {
  vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new DOMException("The storage is off", "SecurityError");
  });
}

function runScript() {
  (0, eval)(script);
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as { matchMedia?: unknown }).matchMedia;
  resetTheme();
});

describe("the saved theme choice", () => {
  it("is system when nothing has been saved", () => {
    expect(savedTheme()).toBe("system");
  });

  it.each(["light", "dark", "system"] as const)("honors a saved %s choice", (choice) => {
    localStorage.setItem(MODE_KEY, choice);
    expect(savedTheme()).toBe(choice);
  });

  it("keeps honoring old saved light and dark choices", () => {
    localStorage.setItem(MODE_KEY, "light");
    expect(resolveTheme(savedTheme(), true)).toBe("light");
    localStorage.setItem(MODE_KEY, "dark");
    expect(resolveTheme(savedTheme(), false)).toBe("dark");
  });

  it.each(["Dark", "blue", "", "auto"])("falls back to system when %j was saved", (value) => {
    localStorage.setItem(MODE_KEY, value);
    expect(savedTheme()).toBe("system");
  });

  it("falls back to system when storage can't be read", () => {
    storageRefuses("getItem");
    expect(savedTheme()).toBe("system");
  });
});

describe("resolving and applying the theme", () => {
  it("resolves system from the device and light or dark directly", () => {
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("sets data-mode and color-scheme on the page", () => {
    applyTheme("dark", false);
    expect(root.dataset.mode).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
    applyTheme("light", true);
    expect(root.dataset.mode).toBe("light");
    expect(root.style.colorScheme).toBe("light");
  });

  it("saves the choice and shows it at once", () => {
    setTheme("dark");
    expect(localStorage.getItem(MODE_KEY)).toBe("dark");
    expect(root.dataset.mode).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
  });

  it("still switches when storage can't be written", () => {
    storageRefuses("setItem");
    expect(() => setTheme("dark")).not.toThrow();
    expect(root.dataset.mode).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
    expect(savedTheme()).toBe("dark");
  });
});

describe("the useTheme hook", () => {
  it("starts on system and follows the device as it changes", () => {
    const fake = media(false);
    const { result, unmount } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("system");
    expect(result.current.mode).toBe("light");
    expect(root.dataset.mode).toBe("light");

    act(() => fake.change(true));
    expect(result.current.mode).toBe("dark");
    expect(root.dataset.mode).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");

    act(() => fake.change(false));
    expect(result.current.mode).toBe("light");
    unmount();
  });

  it("stops following the device after choosing light or dark", () => {
    const fake = media(true);
    const { result } = renderHook(() => useTheme());
    expect(root.dataset.mode).toBe("dark");

    act(() => result.current.setTheme("light"));
    expect(result.current.theme).toBe("light");
    expect(result.current.mode).toBe("light");
    expect(localStorage.getItem(MODE_KEY)).toBe("light");
    expect(fake.listeners.size).toBe(0);

    act(() => fake.change(true));
    expect(result.current.mode).toBe("light");
    expect(root.dataset.mode).toBe("light");
  });

  it("updates every hook when the theme changes", () => {
    media(false);
    const first = renderHook(() => useTheme());
    const second = renderHook(() => useTheme());
    act(() => first.result.current.setTheme("dark"));
    expect(first.result.current.mode).toBe("dark");
    expect(second.result.current.theme).toBe("dark");
    expect(second.result.current.mode).toBe("dark");
  });
});

describe("the script at the top of index.html", () => {
  it("comes first in the head, before anything that draws or loads", () => {
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    expect(head.indexOf("<script>")).toBeLessThan(head.indexOf("<meta name"));
    expect(head).not.toMatch(/<(link rel="stylesheet"|style)/);
  });

  it("uses System by default before anything draws", () => {
    media(true);
    runScript();
    expect(root.dataset.mode).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");

    delete root.dataset.mode;
    root.style.colorScheme = "";
    media(false);
    runScript();
    expect(root.dataset.mode).toBe("light");
    expect(root.style.colorScheme).toBe("light");
  });

  it.each([
    ["light", false, "light"],
    ["dark", true, "dark"],
    ["system", true, "dark"],
    ["system", false, "light"],
  ] as const)("applies the saved %s choice under the same key", (choice, deviceDark, expected) => {
    localStorage.setItem(MODE_KEY, choice);
    media(deviceDark);
    runScript();
    expect(root.dataset.mode).toBe(expected);
    expect(root.style.colorScheme).toBe(expected);
  });

  it("falls back to System when the saved choice is invalid or unreadable", () => {
    localStorage.setItem(MODE_KEY, "blue");
    media(true);
    runScript();
    expect(root.dataset.mode).toBe("dark");

    delete root.dataset.mode;
    root.style.colorScheme = "";
    media(false);
    storageRefuses("getItem");
    expect(runScript).not.toThrow();
    expect(root.dataset.mode).toBe("light");
  });

  it("follows the device live while on System", () => {
    const fake = media(false);
    runScript();
    expect(root.dataset.mode).toBe("light");
    fake.change(true);
    expect(root.dataset.mode).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
    fake.change(false);
    expect(root.dataset.mode).toBe("light");
  });

  it("doesn't listen to the device when light or dark was saved", () => {
    const fake = media(false);
    localStorage.setItem(MODE_KEY, "light");
    runScript();
    fake.change(true);
    expect(root.dataset.mode).toBe("light");
  });

  it.each([
    [null, true],
    [null, false],
    ["light", true],
    ["dark", false],
    ["system", true],
    ["system", false],
    ["bogus", true],
  ])("resolves %j with device dark=%s the same way as lib/mode.ts", (saved, systemDark) => {
    if (saved === null) localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, saved);
    media(systemDark);
    runScript();
    const expected = resolveTheme(
      saved === null ? "system" : saved === "bogus" ? "system" : (saved as Theme),
      systemDark,
    );
    expect(root.dataset.mode).toBe(expected);
    expect(document.documentElement.dataset.mode).toBe(resolveTheme(savedTheme(), systemDark));
  });
});
