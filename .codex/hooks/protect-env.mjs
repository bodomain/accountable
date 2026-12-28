import { readFileSync } from "node:fs";

const { tool_name: tool, tool_input: input } = JSON.parse(
  readFileSync(0, "utf8"),
);
const command = input?.command ?? "";

// Patch headers name the actual files. Matching ordinary shell references is
// conservative because a hook cannot infer all side effects of a command.
const patchTargets = command.matchAll(
  /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm,
);
const targetsEnv =
  tool === "apply_patch"
    ? Array.from(patchTargets, ([, path]) =>
        path.trim().split(/[\\/]/).at(-1),
      ).includes(".env")
    : /(?:^|[\s\\/'"`=<>;|&(:])\.env(?=$|[\s'"`<>;|&),:\]}])/.test(command);

if (targetsEnv) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: "Accountable protects .env from agent edits.",
      },
    }),
  );
}
