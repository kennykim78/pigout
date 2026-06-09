#!/usr/bin/env node
/**
 * CheckYak Contract — token-efficient API-contract verification.
 *
 * Extracts backend NestJS routes (@Controller + @Get/@Post/...) and frontend
 * apiClient.<method>("path") calls, then cross-checks them. Surfaces:
 *   - frontend calls with NO matching backend route  → likely mismatch / 404
 *   - backend routes never called by the frontend     → unused / coverage gap
 *
 * The script extracts and diffs; the LLM reads only the mismatch list instead
 * of reading every controller and api.ts (~1115 lines) by hand.
 *
 * Usage:
 *   node .claude/skills/checkyak-contract/contract.mjs
 *   node .claude/skills/checkyak-contract/contract.mjs --json
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const JSON_OUT = process.argv.includes("--json");

function walk(dir, test, acc = []) {
  for (const e of readdirSync(dir)) {
    if (["node_modules", "dist", "dev-dist", ".git"].includes(e)) continue;
    const p = join(dir, e);
    statSync(p).isDirectory() ? walk(p, test, acc) : test(e) && acc.push(p);
  }
  return acc;
}

// normalize a path: strip slashes, lowercase, turn :param / ${..} into '*'
const seg = (p) =>
  p.replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter(Boolean)
    .map((s) => (/^[:$]/.test(s) || /\$\{/.test(s) ? "*" : s.toLowerCase()));

// ---- backend routes ---------------------------------------------------
const controllers = walk(join(ROOT, "backend", "src"), (e) => e.endsWith(".controller.ts"));
const routes = []; // {method, segs, raw, file}
for (const f of controllers) {
  const src = readFileSync(f, "utf8");
  const base = (src.match(/@Controller\(\s*["'`]([^"'`]*)["'`]/) || [, ""])[1];
  const RE = /@(Get|Post|Put|Patch|Delete)\(\s*(?:["'`]([^"'`]*)["'`])?\s*\)/g;
  let m;
  while ((m = RE.exec(src))) {
    const method = m[1].toUpperCase();
    const sub = m[2] || "";
    const segs = [...seg(base), ...seg(sub)];
    routes.push({ method, segs, raw: `${method} /${segs.join("/")}`, file: f.replace(ROOT, "").replace(/\\/g, "/") });
  }
}

// ---- frontend calls ---------------------------------------------------
const services = walk(join(ROOT, "src", "services"), (e) => /\.(jsx?|tsx?)$/.test(e));
const calls = []; // {method, segs, raw, file}
const CALL_RE = /\.(get|post|put|patch|delete)\(\s*[`'"]([^`'"]+)[`'"]/g;
for (const f of services) {
  const src = readFileSync(f, "utf8");
  let m;
  while ((m = CALL_RE.exec(src))) {
    const method = m[1].toUpperCase();
    let path = m[2];
    if (/^https?:\/\//.test(path)) continue; // absolute external URL
    path = path.replace(/^\/api\b/, ""); // baseURL already has /api
    const segs = seg(path);
    if (!segs.length) continue;
    calls.push({ method, segs, raw: `${method} /${segs.join("/")}`, file: f.replace(ROOT, "").replace(/\\/g, "/") });
  }
}

// ---- match (segment-wise, '*' wildcard) ------------------------------
function matches(aSegs, bSegs) {
  if (aSegs.length !== bSegs.length) return false;
  return aSegs.every((s, i) => s === "*" || bSegs[i] === "*" || s === bSegs[i]);
}
const sameRoute = (a, b) => a.method === b.method && matches(a.segs, b.segs);

const dedupe = (arr) => [...new Map(arr.map((x) => [x.raw, x])).values()];
const uCalls = dedupe(calls);
const uRoutes = dedupe(routes);

const orphanCalls = uCalls.filter((c) => !uRoutes.some((r) => sameRoute(c, r))); // frontend → no backend
const unusedRoutes = uRoutes.filter((r) => !uCalls.some((c) => sameRoute(c, r))); // backend → never called

// ---- render -----------------------------------------------------------
if (JSON_OUT) {
  console.log(JSON.stringify({ counts: { routes: uRoutes.length, calls: uCalls.length, orphanCalls: orphanCalls.length, unusedRoutes: unusedRoutes.length }, orphanCalls, unusedRoutes }, null, 2));
  process.exit(orphanCalls.length ? 1 : 0);
}
console.log("CheckYak API Contract");
console.log("─".repeat(50));
console.log(`backend routes: ${uRoutes.length}   frontend calls: ${uCalls.length}`);
console.log("");
console.log(`✗ frontend calls with NO matching backend route (${orphanCalls.length}):`);
if (orphanCalls.length) for (const c of orphanCalls) console.log(`   ${c.raw.padEnd(34)} ${c.file}`);
else console.log("   none — every frontend call maps to a route ✓");
console.log("");
console.log(`· backend routes never called by frontend (${unusedRoutes.length}, informational):`);
for (const r of unusedRoutes.slice(0, 20)) console.log(`   ${r.raw.padEnd(34)} ${r.file}`);
if (unusedRoutes.length > 20) console.log(`   …+${unusedRoutes.length - 20} more`);
console.log("─".repeat(50));
console.log("Heuristic: dynamic paths/aliases may cause false positives. Verify an orphan call against its controller before treating it as a real break.");
process.exit(orphanCalls.length ? 1 : 0);
