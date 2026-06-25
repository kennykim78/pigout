# CheckYak (피그아웃 / pigout_ko)

AI 음식·OTC 안전성 분석 하이브리드 앱. React 18 + Vite 5 + React Router 7 + Zustand 5 + Tailwind CSS 3 (frontend, packaged as a Capacitor 8 Android app) / NestJS 11 + Express 5 + Supabase + Google Gemini (backend, `backend/`).

Build: `npm run build` (frontend), `cd backend && npm run build` (backend, tsc). Dev: `npm run dev` / `cd backend && npm run start:dev`. **No test suite exists yet** (no root `test` script; backend `npm test` is a stub).

## Deployment — FROZEN

Frontend is deployed on **Vercel** (git-linked, auto-deploys on push to `main`). Backend is **self-hosted on an iwinv KVM VPS via Coolify** — domain `https://checkyak.wemeet.co.kr/api`, container port 3001 (migrated off Koyeb 2026-06-18; old Koyeb backend deleted, **no fallback** — monitoring matters). Do NOT modify `vercel.json`, `Dockerfile`, `eas.json`, the `capacitor.config.ts` server block, the frontend API base URLs (`src/services/api.ts`, `src/services/adminApi.ts`), or `.env*` deploy wiring as a side effect of any task. Backend runtime env vars (e.g. `GEMINI_API_BASE`) live in the **Coolify dashboard → app → Environment Variables (Production)**, not in the repo (`backend/.env` is local-dev only). If a change genuinely needs deploy config, flag it explicitly and let the user decide — never mutate it silently.

## Frontend visual standard

Styling is **Tailwind utility classes** (this project does NOT use SCSS modules). Design tokens are Material-Design-3 colors in `tailwind.config.js` — neutral grey `primary`, brand pink `secondary` (`#ad1d7d` / container `#fe64c1` / `#ffd8e9`). Use named token classes (`bg-secondary`, `text-on-secondary`, …), not raw hex. Korean UI copy.

Known debt: many pages use raw browser `alert()`; prefer the existing modal components (`MedicineAlertModal`, `ImageSourceModal`, `ShareModal`, `StreamingPopup`, …).

## Harness: CheckYak feature delivery

**Goal:** Plan → implement → adversarially verify every change so nothing is reported "done" without real build evidence.

**Trigger:** For any request to implement, build, add, change, fix, refactor, or ship something in CheckYak — and for follow-ups (redo / re-run / update / extend) — use the `checkyak-build` orchestrator skill. It dispatches the specialist agents (`architect`, `frontend-engineer`, `backend-engineer`, `qa-verifier`, plus `security-auditor` & `refactorer` on demand) and the `checkyak-*` tool-skills (`checkyak-impact`, `checkyak-contract`, `checkyak-qa`, `checkyak-test`, `checkyak-run`, `checkyak-screens`). Simple questions and single trivial edits can be answered directly.

**Planning (BMAD):** PRD / architecture / epics → stories live under `docs/bmad/` via the `bmad-*` skills. BMAD is **plan-only** — implementation and the QA gate belong to this harness, never to `bmad-dev-story` / `bmad-quick-dev`. (`_bmad/`, `docs/bmad/`, and `.claude/skills/bmad-*` are personal and git-excluded via `.git/info/exclude`.)

**Change history:**
| Date | Change | Target | Reason |
|------|--------|--------|--------|
| 2026-06-09 | Set up CheckYak harness (6 agents + 7 `checkyak-*` skills incl. `checkyak-build` orchestrator) and installed BMAD (bmm) for planning, mirroring pigout_us | `.claude/agents/*`, `.claude/skills/checkyak-*`, `docs/bmad/`, CLAUDE.md | Bring KO project to parity with the US harness/planning setup |
| 2026-06-25 | Corrected stale deployment doc: backend is Coolify on iwinv VPS (`checkyak.wemeet.co.kr`), not Koyeb (deleted 2026-06-18) | CLAUDE.md Deployment section | Doc said Koyeb; backend was migrated to self-hosted Coolify |
