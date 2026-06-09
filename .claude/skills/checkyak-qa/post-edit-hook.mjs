#!/usr/bin/env node
/**
 * CheckYak post-edit QA hook.
 *
 * Wired as a PostToolUse(Write|Edit) hook in .claude/settings.json. Reads the
 * hook payload on stdin, and ONLY when a TypeScript/JS source file under src/
 * or backend/ was written, runs the fast QA gate (tsc + static scans, no build).
 *
 * Exit code contract (for an async/asyncRewake hook):
 *   0  → source unaffected, or gate passed → stay silent
 *   2  → gate FAILed → wake the model with the gate summary so the type/lint
 *        regression is fixed before moving on
 *
 * jq is not installed on this machine, so the payload is parsed with node.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

// jq is unavailable; read the hook payload from fd 0 and parse with node.
let raw = "";
try {
  raw = readFileSync(0, "utf8");
} catch {
  raw = "";
}

let file = "";
try {
  const payload = JSON.parse(raw || "{}");
  file =
    payload?.tool_input?.file_path ||
    payload?.tool_response?.filePath ||
    payload?.tool_response?.file_path ||
    "";
} catch {
  // unparseable payload → nothing to do
  process.exit(0);
}

const norm = file.replace(/\\/g, "/");
const isSource = /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(norm);
const inScope = /(^|\/)(src|backend)\//.test(norm);
if (!isSource || !inScope) process.exit(0);

let out = "";
let failed = false;
try {
  out = execSync("node .claude/skills/checkyak-qa/qa-gate.mjs --fast", {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 240000,
  });
} catch (e) {
  out = `${e.stdout || ""}${e.stderr || ""}`;
  failed = true; // qa-gate exits non-zero on any FAIL
}

if (failed) {
  console.log("CheckYak auto-QA gate FAILED after editing " + norm + ":\n");
  console.log(out.trim());
  process.exit(2); // wake the model to fix it
}
process.exit(0);
