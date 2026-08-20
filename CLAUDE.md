# CheckYak (피그아웃 / pigout_ko)

AI 음식·OTC 안전성 분석 하이브리드 앱. React 18 + Vite 5 + React Router 7 + Zustand 5 + Tailwind CSS 3 (frontend, packaged as a Capacitor 8 Android app) / NestJS 11 + Express 5 + Supabase + Google Gemini (backend, `backend/`).

Build: `npm run build` (frontend), `cd backend && npm run build` (backend, tsc). Dev: `npm run dev` / `cd backend && npm run start:dev`. **No test suite exists yet** (no root `test` script; backend `npm test` is a stub).

## Deployment — FROZEN

Frontend is deployed on **Vercel** (git-linked, auto-deploys on push to `main`). Backend is **self-hosted on an iwinv KVM VPS via Coolify** — domain `https://checkyak.wemeet.co.kr/api`, container port 3001 (migrated off Koyeb 2026-06-18; old Koyeb backend deleted, **no fallback** — monitoring matters). Do NOT modify `vercel.json`, `Dockerfile`, `eas.json`, the `capacitor.config.ts` server block, the frontend API base URLs (`src/services/api.ts`, `src/services/adminApi.ts`), or `.env*` deploy wiring as a side effect of any task. Backend runtime env vars (e.g. `GEMINI_API_BASE`) live in the **Coolify dashboard → app → Environment Variables (Production)**, not in the repo (`backend/.env` is local-dev only). If a change genuinely needs deploy config, flag it explicitly and let the user decide — never mutate it silently.

**Android app loads bundled assets, not a remote URL.** `capacitor.config.ts` used to set `server.url = "https://pigout.vercel.app"`, which made the APK/AAB a shell that rendered a remote site under the old brand. That was removed on 2026-08-19 — **do not re-add `server.url`**. Consequences to keep in mind:
- The WebView origin is now `https://localhost`, so `backend/src/main.ts` CORS **must** keep `https://localhost` in its allowlist or every API call from the app is blocked.
- Shipping a frontend change to the app now requires `npm run build` → `npx cap sync android` → rebuild the AAB. A Vercel deploy alone no longer updates the installed app (it still updates the web/shared-result pages).

## Frontend visual standard

Styling is **Tailwind utility classes** (this project does NOT use SCSS modules). Design tokens are Material-Design-3 colors in `tailwind.config.js` — neutral grey `primary`, brand pink `secondary` (`#ad1d7d` / container `#fe64c1` / `#ffd8e9`). Use named token classes (`bg-secondary`, `text-on-secondary`, …), not raw hex. Korean UI copy.

Raw browser dialogs (`alert()` / `confirm()` / `prompt()`) were all removed on 2026-08-19 — keep it that way. Use the shared modals: `AppAlertModal` (notice), `ConfirmModal` (destructive confirm — one shared copy at `src/components/ConfirmModal.jsx`, used by both the app and the admin screens), `ManualMedicineModal` (form input), plus the domain ones (`MedicineAlertModal`, `ImageSourceModal`, `ShareModal`, `StreamingPopup`, …). Utility modules that can't render (e.g. `src/utils/shareHelper.js`) take a `notify` callback from the caller instead.

## Harness: CheckYak feature delivery

**Goal:** Plan → implement → adversarially verify every change so nothing is reported "done" without real build evidence.

**Trigger:** For any request to implement, build, add, change, fix, refactor, or ship something in CheckYak — and for follow-ups (redo / re-run / update / extend) — use the `checkyak-build` orchestrator skill. It dispatches the specialist agents (`architect`, `frontend-engineer`, `backend-engineer`, `qa-verifier`, plus `security-auditor` & `refactorer` on demand) and the `checkyak-*` tool-skills (`checkyak-impact`, `checkyak-contract`, `checkyak-qa`, `checkyak-test`, `checkyak-run`, `checkyak-screens`). Simple questions and single trivial edits can be answered directly.

**Planning (BMAD):** PRD / architecture / epics → stories live under `docs/bmad/` via the `bmad-*` skills. BMAD is **plan-only** — implementation and the QA gate belong to this harness, never to `bmad-dev-story` / `bmad-quick-dev`. (`_bmad/`, `docs/bmad/`, and `.claude/skills/bmad-*` are personal and git-excluded via `.git/info/exclude`.)

**Change history:**
| Date | Change | Target | Reason |
|------|--------|--------|--------|
| 2026-06-09 | Set up CheckYak harness (6 agents + 7 `checkyak-*` skills incl. `checkyak-build` orchestrator) and installed BMAD (bmm) for planning, mirroring pigout_us | `.claude/agents/*`, `.claude/skills/checkyak-*`, `docs/bmad/`, CLAUDE.md | Bring KO project to parity with the US harness/planning setup |
| 2026-06-25 | Corrected stale deployment doc: backend is Coolify on iwinv VPS (`checkyak.wemeet.co.kr`), not Koyeb (deleted 2026-06-18) | CLAUDE.md Deployment section | Doc said Koyeb; backend was migrated to self-hosted Coolify |
| 2026-08-19 | Google Play 정지 대응 전면 점검: 브랜드 4종(먹어도돼지/체체크/Pigout AI/pigout) → 체크약 통일, `server.url` 원격 로드 제거(+CORS `https://localhost`), 인앱 데이터 삭제·AI 결과 신고 기능 추가, 릴리스 로그 스트립 | `src/**`, `backend/src/**`, `capacitor.config.ts`, `AndroidManifest.xml`, `vite.config.js` | 아이콘/스플래시 외 잔존 정책 위반 및 브랜드 불일치 제거 (`_workspace/21_play_policy_audit.md`) |
| 2026-08-19 | P2 정리: 소셜 로그인 죽은 코드 제거(앱은 기기 기반, 로그인 없음) + 약관·방침의 소셜 계정 수집 고지 삭제, raw `alert`/`confirm`/`prompt` 전면 제거 및 `ConfirmModal` 중복 통합, 죽은 이미지 검색 경로 제거, `puppeteer`→devDeps·`prop-types` 삭제, 죽은 AdMob 핀 제거 | `src/**`, `backend/src/image/**`, `backend/src/users/**`, `package.json`, `android/app/build.gradle` | 실제와 다른 고지·죽은 코드 정리 및 UI 일관성 |
