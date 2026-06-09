---
name: checkyak-build
description: Orchestrate any CheckYak feature, bugfix, or refactor end-to-end across the specialist agent team (architect → frontend/backend engineers → qa-verifier, with security-auditor & refactorer on demand). Plans, implements, and ADVERSARIALLY verifies every "done" claim against real build/test output. Use whenever asked to implement, build, add, change, fix, refactor, or ship anything in CheckYak — and for follow-ups like "redo", "re-run", "update", "improve the result", "now also do X", or "just the backend part again". Do NOT use for a one-line question, a single trivial edit you can make directly, or a pure read-only lookup.
---

# CheckYak Build Orchestrator

Coordinates the CheckYak specialist agents and tool-skills into a **generate → verify** pipeline so that nothing is reported "done" without real evidence. You (the main thread) are the orchestrator/leader: you decompose, dispatch agents, collect structured returns, and gate progress on verification.

**Execution mode: sub-agents (`Agent` tool).** The CheckYak agents return raw structured output to their caller, so direct `Agent` calls (with `run_in_background` for parallel independent work) fit better than a comms-heavy team. Escalate to a team only if a step genuinely needs live back-and-forth.

## The team (who)

| Agent (`subagent_type`) | Role | When |
|---|---|---|
| `architect` | Plan, decompose, blast-radius | First, for any multi-file change |
| `frontend-engineer` | React/Vite/Zustand/Tailwind + Capacitor impl | Frontend steps |
| `backend-engineer` | NestJS/Supabase/Gemini impl | Backend steps |
| `qa-verifier` | Adversarial verification of every claim | After **every** implementation step |
| `security-auditor` | Read-only audit (auth/CORS/RLS/secrets) | After any auth/CORS/env change, before release |
| `refactorer` | Cleanup/dedup/code-split, no behavior change | Quality passes only |

## The tool-skills (how — deterministic, token-cheap)

Prefer these over reading source files; each is one command with a compact summary.

| Skill | Use for |
|---|---|
| `checkyak-impact` | Blast radius of a change (who imports the touched file) — run **before** editing a shared store/service/component |
| `checkyak-contract` | Frontend↔backend API contract check — run after touching a controller route or `api.ts` |
| `checkyak-qa` | Full QA gate (tsc, build, static scans) — the release gate |
| `checkyak-test` | Scaffold/run unit/E2E/backend tests (none exist yet) |
| `checkyak-run` | Launch the app locally and confirm it serves |
| `checkyak-screens` | Capture mobile-viewport screenshots for UI review |

## Workflow

### Phase 0 — Context check (always first)

Decide the run mode from `_workspace/` and the request:
- `_workspace/` **absent** → **initial run**.
- `_workspace/` **present** + user asks to redo/improve/extend a part → **partial re-run**: re-dispatch only the affected agent(s), feed them their prior `_workspace/` artifact to improve.
- `_workspace/` **present** + a genuinely new task → **new run**: move old `_workspace/` to `_workspace_prev/`, start fresh.

Create `_workspace/` for intermediate artifacts. Naming: `{step}_{agent}_{artifact}.md` (e.g. `01_architect_plan.md`, `03_qa_verdict.md`).

### Phase 1 — Plan (architect)

1. If the change touches a shared store/service/component, run `checkyak-impact` first and pass the dependents list to the architect.
2. Dispatch `architect` with the request + impact data. It returns a numbered plan: each step names file(s), the change, and a `done = <observable>` criterion.
3. Save to `_workspace/01_architect_plan.md`. Show the user the plan summary. For a large or ambiguous change, confirm before implementing; for a clear, scoped change, proceed.

### Phase 2 — Implement (frontend / backend engineers)

For each plan step:
- Route to `frontend-engineer` or `backend-engineer` (or both). **Independent steps run in parallel** via `run_in_background: true`; dependent steps run in order.
- Each engineer must run its build (`npm run build` / `cd backend && npm run build`) and report `file:line` changes + verbatim build result. A red build is never "done".
- For native/Capacitor changes, the engineer flags that an Android rebuild (`npx cap sync android`) is needed — it cannot be verified from a web build.
- Save each engineer's report to `_workspace/02_{agent}_{step}.md`.

### Phase 3 — Verify (qa-verifier) — the gate

**Non-negotiable and incremental**: run after *each* implementation step, not once at the end.

1. Dispatch `qa-verifier` with the engineer's specific claim. It reproduces: runs the build, reads the actual `file:line`, returns `{ claim, verified, evidence, gaps }`. Remember: there is **no test suite yet**, so "tests pass" is not valid evidence — only build output + read code + (optionally) the running app.
2. If `verified: false` → loop back to Phase 2 with the gap (max 1 auto-retry per step; if it fails again, report the blocker, do not silently proceed).
3. If the step touched a route or `api.ts` → also run `checkyak-contract`.
4. Save verdicts to `_workspace/03_qa_{step}.md`.

### Phase 4 — Specialists (conditional)

- **Auth / CORS / env / secret change** → dispatch `security-auditor` (read-only). Surface CRIT/HIGH findings before considering the work shippable. Recommendations must respect frozen deploy (Vercel/Koyeb) — suggest, don't mutate deploy config.
- **Cleanup requested or debt touched** → dispatch `refactorer` (one concern per pass), then re-verify with `qa-verifier` (build must still pass).

### Phase 5 — Release gate & report

1. Run `checkyak-qa` for the full deterministic gate.
2. For UI changes, offer `checkyak-run` + `checkyak-screens` for a visual check.
3. Report: what changed (`file:line`), QA evidence, any unresolved gaps/findings. Never claim done on red.
4. **Ask for feedback** ("anything to improve in the result or the workflow?").

## Constraints

- **Deployment is frozen**: Vercel (frontend) + Koyeb (backend) are git-linked. No agent edits `vercel.json`, `Dockerfile`, `Procfile`, `eas.json`, `capacitor.config.ts` server block, or `.env*` as a side effect — flag it instead.
- **BMAD is plan-only** (`docs/bmad/`): use bmad-* skills for PRD/architecture/stories, never to implement. Implementation + the QA gate belong to this harness.

## Data-passing protocol

- **Return-value based** (primary): collect each agent's structured return.
- **File based** (artifacts): everything intermediate goes to `_workspace/{step}_{agent}_{artifact}.md`; only final deliverables land in source.

## Error handling

- Agent fails / returns nothing → retry once; if it fails again, proceed without it and **explicitly note the omission**.
- Conflicting results between agents → present both with their source; let evidence (qa-verifier) decide.
- Verification fails twice on the same step → stop that step, report the blocker with the failing command output. A false "verified" is the worst outcome.

## Test scenarios

**Normal flow** — "음식 분석 결과 화면에 알레르기 경고 칩 추가":
Phase 0 (initial) → `checkyak-impact` on analysisStore → `architect` plan → `frontend-engineer` implements + builds → `qa-verifier` verifies build/behavior → `checkyak-qa` gate → report.

**Error flow** — engineer claims done but `qa-verifier` finds the build red:
qa-verifier returns `verified: false` with the tsc error → orchestrator loops back with the exact error → re-verify → if still red after one retry, report the blocker verbatim and stop (no "done").
