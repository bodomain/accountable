import { useEffect, useState, useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";
export type ResolvedMode = "light" | "dark";

/** The script at the top of index.html reads the same key, so keep the two in step. */
export const MODE_KEY = "accountable-mode";
const MEDIA_QUERY = "(prefers-color-scheme: dark)";
const CHANGE_EVENT = "accountable-theme-change";

let memoryTheme: Theme | null = null;

function valid(value: string | null): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

/** The choice saved in this browser. System when there isn't one, it's invalid or it can't be read. */
export function savedTheme(): Theme {
  if (memoryTheme) return memoryTheme;
  try {
    const value = localStorage.getItem(MODE_KEY);
    return valid(value) ? value : "system";
  } catch {
    return "system";
  }
}

export function prefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(MEDIA_QUERY).matches;
}

export function resolveTheme(theme: Theme, systemDark: boolean): ResolvedMode {
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

/** Puts the resolved mode on the page so CSS tokens and browser controls follow. */
export function applyTheme(theme: Theme, systemDark = prefersDark()): ResolvedMode {
  const mode = resolveTheme(theme, systemDark);
  const root = document.documentElement;
  root.dataset.mode = mode;
  root.style.colorScheme = mode;
  return mode;
}

function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Saves the choice and shows it at once. */
export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(MODE_KEY, theme);
    memoryTheme = null;
  } catch {
    memoryTheme = theme;
  }
  applyTheme(theme);
  notify();
}

/** Clears the in-memory fallback between unit tests. */
export function resetTheme() {
  memoryTheme = null;
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export type ThemeState = { theme: Theme; mode: ResolvedMode; setTheme: (theme: Theme) => void };

/** The saved theme choice, live system changes while on system, and a setter. */
export function useTheme(): ThemeState {
  const theme = useSyncExternalStore(subscribe, savedTheme, savedTheme);
  const [systemDark, setSystemDark] = useState(prefersDark);
  const mode = resolveTheme(theme, systemDark);

  useEffect(() => {
    applyTheme(theme, systemDark);
  }, [theme, systemDark]);

  useEffect(() => {
    if (theme !== "system" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(MEDIA_QUERY);
    const update = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [theme]);

  return { theme, mode, setTheme };
}
