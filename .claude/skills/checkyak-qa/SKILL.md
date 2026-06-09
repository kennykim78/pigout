---
name: checkyak-qa
description: Run the full CheckYak QA gate (typecheck, build, backend build, console.log/alert()/TODO/dup-dep scans) as ONE deterministic command that prints a compact pass/fail summary. Token-efficient — use this instead of reading source files when asked to QA, health-check, run checks, or gate a commit/release for CheckYak.
---

# CheckYak QA Gate (token-efficient)

The point of this skill is **token economy**: a script does the heavy lifting and returns a ~30-line summary, so you do NOT read source files or scroll full build logs to assess project health. Run one command, read one small report.

## Run it

```bash
node .claude/skills/checkyak-qa/qa-gate.mjs          # full: tsc + vite build + backend tsc + scans
node .claude/skills/checkyak-qa/qa-gate.mjs --fast   # tsc + static scans only (no build, fast)
node .claude/skills/checkyak-qa/qa-gate.mjs --json    # machine-readable summary
```

Exit code is non-zero if any check FAILs — safe to use as a pre-commit gate.

## What it checks

| Check | Tool | Means |
|---|---|---|
| eslint | `eslint .` | **auto-SKIP** — no eslint config in this project yet |
| tsc --noEmit | `tsc` | type errors across src + backend |
| frontend build | `vite build` | builds + vendor chunk size |
| frontend tests | `npm test` | **auto-SKIP** — no test script / suite yet |
| backend tsc | `tsc` in backend/ | backend compiles |
| console.log | static scan | prod-log leakage count |
| raw alert() | static scan | browser `alert()` usage (prefer modal components) |
| TODO/FIXME | static scan | unresolved markers |
| dup deps | package.json | chart.js+recharts, react-qr-scanner ×2 |

## How to use in a QA pass

1. Run `--fast` first for a quick read; run the full gate before declaring QA done.
2. Only the FAIL section prints log tails — read those, fix, re-run. Don't open files the gate already cleared.
3. For things a static gate can't catch, escalate:
   - **Behavioral correctness** → `qa-verifier` subagent (no auto test suite exists yet).
   - **Live app / user flow** → `checkyak-run` skill.
   - **Security** → `security-auditor` subagent or built-in `security-review`.

## Note on SKIPs

`eslint` and `frontend tests` SKIP because the project genuinely lacks an eslint config and a test suite — this is honest reporting, not a passed check. When the toolchain grows (see `checkyak-test`), these become real gates automatically.

## Token rule

Prefer this gate's summary over re-reading source. Escalate to file-level reading only for the specific files a FAIL points at.
