import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import open from "open";
import { createServer } from "vite";

const mode = process.argv[2];
if (mode === "test") {
  const dir = mkdtempSync(join(tmpdir(), "accountable-"));
  process.env.ACCOUNTABLE_TEST = "1";
  process.env.TEST_DATABASE = join(dir, "browser.test.sqlite3");
  process.env.COVERAGE_FILE = join(dir, ".coverage");
  try {
    const suites = [
      [
        process.execPath,
        "node_modules/vitest/vitest.mjs",
        "run",
        "--root",
        "frontend",
        "--coverage",
        "--coverage.reportsDirectory",
        join(dir, "frontend-coverage"),
      ],
      ["uv", "run", "--locked", "pytest", "--cov"],
    ];
    if (!process.argv.includes("--unit")) {
      suites.push([
        process.execPath,
        "node_modules/@playwright/test/cli.js",
        "test",
      ]);
    }
    for (const [command, ...args] of suites) {
      if (spawnSync(command, args, { stdio: "inherit" }).status !== 0)
        process.exitCode = 1;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
} else {
  const testing = mode === "browser";
  if (testing && !process.env.ACCOUNTABLE_TEST)
    throw Error("Missing test environment");
  const host = "127.0.0.1",
    port = testing ? 5198 : 5173,
    apiPort = testing ? 8198 : 8000;
  const target = "http://" + host + ":" + apiPort,
    url = "http://" + host + ":" + port;
  const child = spawn(
    "uv",
    [
      "run",
      "uvicorn",
      "backend.api:app",
      "--host",
      host,
      "--port",
      String(apiPort),
    ],
    { stdio: "inherit" },
  );
  let server,
    stopping = false;
  async function stop(code) {
    if (stopping) return;
    stopping = true;
    if (process.platform === "win32")
      spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
    else child.kill("SIGTERM");
    await server?.close();
    process.exitCode = code;
  }
  child.on("exit", () => stop(1));
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
  try {
    for (let i = 0; i < 300; i++) {
      if (stopping) throw Error("Backend stopped");
      if (
        await fetch(target + "/api/dashboard")
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
      if (i === 299) throw Error("API unavailable");
      await delay(200);
    }
    server = await createServer({
      root: "frontend",
      server: {
        host,
        port,
        strictPort: true,
        proxy: { "/api": target },
        fs: {
          allow: [
            join(process.cwd(), "frontend"),
            join(process.cwd(), "node_modules"),
          ],
        },
      },
    });
    await server.listen();
    console.log(url);
    if (!testing) await open(url);
  } catch (e) {
    console.error(e);
    await stop(1);
  }
}
