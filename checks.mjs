import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

function run(command, args, label = [command, ...args].join(" ")) {
  console.log(`\n> ${label}`);
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exitCode = 1;
}

function npm(...args) {
  run(
    process.execPath,
    [process.env.npm_execpath, ...args],
    ["npm", ...args].join(" "),
  );
}

function gitleaks(...args) {
  run("gitleaks", [...args, "--redact", "--no-banner", "--verbose"]);
}

function scanWorkingTree() {
  const snapshot = mkdtempSync(join(tmpdir(), "accountable-gitleaks-"));
  try {
    const files = spawnSync(
      "git",
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
    );
    if (files.status !== 0)
      throw files.error ?? Error(files.stderr || "git ls-files failed");

    for (const file of new Set(files.stdout.split("\0"))) {
      // Deleted files and symlinks have no working-tree content to scan.
      if (!file || !lstatSync(file, { throwIfNoEntry: false })?.isFile())
        continue;
      const destination = join(snapshot, file);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(file, destination);
    }
    gitleaks("dir", snapshot);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    rmSync(snapshot, { recursive: true, force: true });
  }
}

const mode = process.argv[2];
const preCommit = mode === "--pre-commit";
if (!preCommit) {
  npm("run", "check:prettier");
  run("uv", ["run", "--locked", "ruff", "format", "--check", "backend"]);
}
npm("run", "check:eslint");
run("uv", ["run", "--locked", "ruff", "check", "backend"]);
npm("run", "typecheck", "-w", "frontend");
run("uv", ["run", "--locked", "ty", "check", "backend"]);
if (!preCommit) gitleaks("git", "--log-opts=--all", ".");
gitleaks("git", "--staged", ".");
if (!preCommit) {
  scanWorkingTree();
  npm("test", ...(mode === "--quick" ? ["--", "--unit"] : []));
}
