---
name: checkyak-contract
description: Cross-check CheckYak frontend API calls against backend NestJS routes — find frontend calls with no matching route (likely 404/mismatch) and unused routes. ONE command, compact diff. Token-efficient API-contract verification. Use when asked to verify the API contract, find interface mismatches, or after changing a controller route or api.ts.
---

# CheckYak API Contract (token-efficient)

A script extracts backend routes (`@Controller` + `@Get/@Post/...`) and frontend `apiClient.<method>("path")` calls and diffs them — so you do NOT read every controller and the ~1115-line `api.ts` by hand.

## Run it

```bash
node .claude/skills/checkyak-contract/contract.mjs
node .claude/skills/checkyak-contract/contract.mjs --json
```

Exit code is non-zero if any frontend call has no matching backend route.

## Output

- **✗ frontend calls with NO matching backend route** — the actionable list. These are likely 404s / interface mismatches.
- **· backend routes never called by the frontend** — informational (dead routes or untested surface).
- Path params (`:id`) and template literals (`${id}`) are normalized to a `*` wildcard; the global `/api` prefix is accounted for.

## How to use it

1. Run after any change to a controller path or to `src/services/api.ts` (or `adminApi.ts`).
2. For each orphan call, open ONLY that controller to confirm whether the route was renamed/removed or the path is dynamic (false positive).
3. Pair with `checkyak-test` to add a contract test for the routes you confirm.

## Limits

- Heuristic string matching. Dynamically-built paths or non-`apiClient` HTTP calls can produce false positives/negatives — always verify an orphan against the real controller before treating it as a break.
- Scans `src/services/` for calls; API calls outside that folder won't be counted.
