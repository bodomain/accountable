import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

const TEST_AUTH_STORAGE_KEY = "accountable-test-auth";
const TEST_AUTH_SESSION = {
  name: "Test User",
  email: "test@example.com",
  token: "accountable-test-token",
};

beforeEach(async () => {
  const { initAuth } = await import("./lib/auth");
  localStorage.setItem(TEST_AUTH_STORAGE_KEY, JSON.stringify(TEST_AUTH_SESSION));
  await initAuth({
    supabaseUrl: "",
    supabasePublishableKey: "",
    testAuth: true,
    testToken: TEST_AUTH_SESSION.token,
  });
});

afterEach(cleanup);

// jsdom keeps storage and the page's own element between tests, so one test's mode
// or session would otherwise carry into the next.
afterEach(async () => {
  localStorage.clear();
  delete document.documentElement.dataset.mode;
  document.documentElement.style.colorScheme = "";
  const { resetAuth } = await import("./lib/auth");
  resetAuth();
  const { resetTheme } = await import("./lib/mode");
  resetTheme();
});

// jsdom leaves these out, and Radix and cmdk call them.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
