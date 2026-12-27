import { existsSync } from "node:fs";
import { resolve } from "node:path";
const localChrome = resolve(".cache/chrome/chrome");
const executable =
  process.env.CHROME_PATH ||
  (existsSync(localChrome) ? localChrome : undefined);
import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:5198";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: {
    baseURL,
    channel: executable ? undefined : "chrome",
    launchOptions: { executablePath: executable },
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: "node scripts.mjs browser",
    url: baseURL,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
