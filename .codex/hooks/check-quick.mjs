import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const event = JSON.parse(readFileSync(0, "utf8"));
if (event.stop_hook_active) process.exit(0);

const result = spawnSync("npm", ["run", "check:quick"], {
  cwd: new URL("../../", import.meta.url),
  encoding: "utf8",
  shell: process.platform === "win32",
  timeout: 165_000,
  maxBuffer: 8 * 1024 * 1024,
});

if (result.status !== 0) {
  const output = [result.error?.message, result.stdout, result.stderr]
    .filter(Boolean)
    .join("\n");
  console.log(
    JSON.stringify({
      decision: "block",
      reason:
        "npm run check:quick failed. Fix the failures and rerun the check. Report any remaining failures before finishing.\n\n" +
        output.slice(-16_000),
    }),
  );
}
