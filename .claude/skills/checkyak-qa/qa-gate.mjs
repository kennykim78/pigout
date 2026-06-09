#!/usr/bin/env node
/**
 * CheckYak QA Gate — token-efficient static QA.
 *
 * Runs every deterministic check that this project actually supports (typecheck,
 * build, backend build, static scans) and prints ONE compact summary (~30 lines).
 * The point is that the LLM runs this single command and reads a small report
 * instead of reading source files or scrolling full build logs. Verbose tool
 * output is suppressed unless a check fails, and even then only the tail shows.
 *
 * Note vs RxLoop/US: CheckYak has NO eslint config and NO `test` script yet, so
 * those checks auto-SKIP (detected, not hard-failed) instead of reporting a
 * misleading FAIL. Add them back as real checks when the toolchain grows.
 *
 * Usage:
 *   node .claude/skills/checkyak-qa/qa-gate.mjs            # full (incl. vite build)
 *   node .claude/skills/checkyak-qa/qa-gate.mjs --fast     # skip vite build (tsc + scans)
 *   node .claude/skills/checkyak-qa/qa-gate.mjs --json      # machine-readable summary only
 */
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FAST = process.argv.includes("--fast");
const JSON_OUT = process.argv.includes("--json");

const results = [];
const add = (status, name, detail, log) => results.push({ status, name, detail, log });

function run(cmd, cwd = ROOT) {
  try {
    const out = execSync(cmd, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 240000 });
    return { ok: true, out };
  } catch (e) {
    return { ok: false, out: `${e.stdout || ""}${e.stderr || ""}` };
  }
}

const tail = (s, n = 15) => s.trim().split(/\r?\n/).slice(-n).join("\n");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

// 1. ESLint (only if a config exists) -----------------------------------
{
  const hasEslint = ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", ".eslintrc", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc.json", ".eslintrc.yml"]
    .some((f) => existsSync(join(ROOT, f)));
  if (!hasEslint) add("SKIP", "eslint", "no eslint config in project");
  else {
    const r = run("npx eslint . --no-error-on-unmatched-pattern");
    const m = r.out.match(/(\d+)\s+problems?\s+\((\d+)\s+errors?,\s+(\d+)\s+warnings?\)/);
    const errors = m ? +m[2] : r.ok ? 0 : null;
    const warns = m ? +m[3] : 0;
    if (errors === 0) add("PASS", "eslint", `0 err / ${warns} warn`);
    else if (errors === null) add("FAIL", "eslint", "could not parse", tail(r.out));
    else add("FAIL", "eslint", `${errors} err / ${warns} warn`, tail(r.out));
  }
}

// 2. TypeScript typecheck (whole project) -------------------------------
{
  const r = run("npx tsc --noEmit");
  const errs = (r.out.match(/error TS\d+/g) || []).length;
  if (r.ok && errs === 0) add("PASS", "tsc --noEmit", "no type errors");
  else add("FAIL", "tsc --noEmit", `${errs} type error(s)`, tail(r.out));
}

// 3. Frontend build (vite) — slow, skipped in --fast --------------------
if (!FAST) {
  const r = run("npm run build");
  if (r.ok) {
    const vendor = r.out.match(/([\w-]*vendor[\w-]*\.js)\s+([\d.]+\s*kB)[^\n]*gzip:\s*([\d.]+\s*kB)/i);
    add("PASS", "frontend build", vendor ? `${vendor[1]} ${vendor[2].trim()} (gzip ${vendor[3].trim()})` : "built ok");
  } else add("FAIL", "frontend build", "vite build failed", tail(r.out));
} else add("SKIP", "frontend build", "--fast");

// 4. Frontend tests (only if a real test script exists) -----------------
{
  const t = pkg.scripts?.test;
  const real = t && !/no test specified|^echo/i.test(t);
  if (!real) add("SKIP", "frontend tests", "no test script (project has no test suite yet)");
  else {
    const r = run("npm test -- --silent");
    if (r.ok) add("PASS", "frontend tests", "passed");
    else add("FAIL", "frontend tests", "tests failed", tail(r.out));
  }
}

// 5. Backend build (tsc) ------------------------------------------------
if (existsSync(join(ROOT, "backend", "tsconfig.json"))) {
  const r = run("npm run build", join(ROOT, "backend"));
  if (r.ok) add("PASS", "backend tsc", "compiles");
  else add("FAIL", "backend tsc", "tsc failed", tail(r.out));
}

// 6. Static scans (no subprocess — cheap) -------------------------------
function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const e of readdirSync(dir)) {
    if (e === "node_modules" || e === "dist" || e === "dev-dist" || e === ".git") continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else if (/\.(jsx?|tsx?)$/.test(e)) acc.push(p);
  }
  return acc;
}
{
  const files = walk(join(ROOT, "src"));
  let consoleLogs = 0, consoleFiles = 0, todos = 0, alerts = 0, alertFiles = 0;
  for (const f of files) {
    const t = readFileSync(f, "utf8");
    const c = (t.match(/console\.log\(/g) || []).length;
    if (c) { consoleLogs += c; consoleFiles++; }
    const a = (t.match(/(?<![\w.])alert\(/g) || []).length;
    if (a) { alerts += a; alertFiles++; }
    todos += (t.match(/\b(TODO|FIXME|HACK|XXX)\b/g) || []).length;
  }
  add(consoleLogs ? "WARN" : "PASS", "console.log", consoleLogs ? `${consoleLogs} in ${consoleFiles} file(s)` : "none in src/");
  add(alerts ? "WARN" : "PASS", "raw alert()", alerts ? `${alerts} in ${alertFiles} file(s) — prefer modal components` : "none");
  add(todos ? "WARN" : "PASS", "TODO/FIXME", todos ? `${todos} marker(s)` : "none");
}

// 7. Duplicate / redundant deps ----------------------------------------
{
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const dupGroups = [
    ["chart.js", "recharts"],
    ["react-qr-scanner", "@yudiel/react-qr-scanner"],
  ];
  const hits = dupGroups.filter((g) => g.every((d) => deps[d])).map((g) => g.join("+"));
  add(hits.length ? "WARN" : "PASS", "dup deps", hits.length ? hits.join(", ") : "none");
}

// ---- Render -----------------------------------------------------------
const counts = results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
if (JSON_OUT) {
  console.log(JSON.stringify({ counts, results: results.map(({ log, ...r }) => r) }, null, 2));
} else {
  const icon = { PASS: "✓", FAIL: "✗", WARN: "!", SKIP: "·" };
  console.log("CheckYak QA Gate" + (FAST ? " (--fast)" : ""));
  console.log("─".repeat(46));
  for (const r of results)
    console.log(`[${r.status.padEnd(4)}] ${(icon[r.status] || " ")} ${r.name.padEnd(18)} ${r.detail}`);
  console.log("─".repeat(46));
  console.log(
    `${counts.PASS || 0} PASS · ${counts.FAIL || 0} FAIL · ${counts.WARN || 0} WARN · ${counts.SKIP || 0} SKIP`
  );
  const fails = results.filter((r) => r.status === "FAIL" && r.log);
  if (fails.length) {
    console.log("\nFAIL details (last lines):");
    for (const f of fails) console.log(`\n── ${f.name} ──\n${f.log}`);
  }
}
process.exit(counts.FAIL ? 1 : 0);
