---
name: checkyak-impact
description: Compute the blast radius of a code change in CheckYak — which files transitively import the changed file(s) — as ONE command that prints a compact dependents list. Token-efficient regression-prevention. Use before/after editing a shared store, service, or component, or when asked "what does this change affect / what could break".
---

# CheckYak Impact (regression-prevention, token-efficient)

A script walks the reverse import graph over `src/` so you do NOT manually trace imports across the tree. Run one command, read the dependents list, re-test only those.

## Run it

```bash
node .claude/skills/checkyak-impact/impact.mjs                          # targets = current git diff
node .claude/skills/checkyak-impact/impact.mjs src/store/medicineStore.ts   # explicit target(s)
node .claude/skills/checkyak-impact/impact.mjs --json
```

## Output

For each changed file: **direct importers**, **transitive dependents** (full set), and a `risk` heuristic (LOW/MED/HIGH by dependent count).

## How to use it for regression-prevention

1. Before a refactor: run with the file you're about to change → know what you might break.
2. After editing: run with no args (uses `git diff`) → get the exact set of dependents to re-test.
3. Feed that set to `checkyak-qa` (build/type gate) or to `qa-verifier` for behavioral checks.
4. Only open the dependent files the report names — don't scan the whole tree.

## Limits

- Resolves **relative** imports only; package imports are intentionally ignored.
- Static graph: dynamic `import()` by computed string won't be tracked. For runtime behavior, escalate to `qa-verifier`.
- Covers the web layer (`src/`) only — native Capacitor (`android/`) coupling is not in this graph.
