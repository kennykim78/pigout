# 메디잇 MediEat (repo: pigout_ko)

AI 음식·OTC 안전성 분석 하이브리드 앱. React 18 + Vite 5 + React Router 7 + Zustand 5 + Tailwind CSS 3 (frontend, packaged as a Capacitor 8 Android app) / NestJS 11 + Express 5 + Supabase + Google Gemini (backend, `backend/`).

Build: `npm run build` (frontend **web/Vercel** — 관리자 콘솔 포함), `npm run build:app` (frontend **Android 번들** — 관리자 콘솔 제외, `cap sync` 전에 반드시 이걸 쓸 것), `cd backend && npm run build` (backend, tsc). Dev: `npm run dev` / `cd backend && npm run start:dev`. **No test suite exists yet** (no root `test` script; backend `npm test` is a stub).

## Deployment — FROZEN

Frontend is deployed on **Vercel** (git-linked, auto-deploys on push to `main`). Backend is **self-hosted on an iwinv KVM VPS via Coolify** — domain `https://medieat.wemeet.co.kr/api`, container port 3001 (migrated off Koyeb 2026-06-18; old Koyeb backend deleted, **no fallback** — monitoring matters). Do NOT modify `vercel.json`, `Dockerfile`, `eas.json`, the `capacitor.config.ts` server block, the frontend API base URLs (`src/services/api.ts`, `src/services/adminApi.ts`), or `.env*` deploy wiring as a side effect of any task. Backend runtime env vars (e.g. `GEMINI_API_BASE`) live in the **Coolify dashboard → app → Environment Variables (Production)**, not in the repo (`backend/.env` is local-dev only). If a change genuinely needs deploy config, flag it explicitly and let the user decide — never mutate it silently.

**Android app loads bundled assets, not a remote URL.** `capacitor.config.ts` used to set `server.url = "https://pigout.vercel.app"`, which made the APK/AAB a shell that rendered a remote site under the old brand. That was removed on 2026-08-19 — **do not re-add `server.url`**. Consequences to keep in mind:
- The WebView origin is now `https://localhost`, so `backend/src/main.ts` CORS **must** keep `https://localhost` in its allowlist or every API call from the app is blocked.
- Shipping a frontend change to the app requires **`npm run build:app`** → `npx cap sync android` → rebuild the AAB. A Vercel deploy alone no longer updates the installed app (it still updates the web/shared-result pages).
- `cleartext` / `allowMixedContent` were removed on 2026-09-01 — all endpoints are HTTPS, and leaving them on stamps `usesCleartextTraffic="true"` into the merged manifest, which Play's pre-launch report flags. Keep `androidScheme: "https"` + `hostname: "localhost"`.

## App identity — 메디잇 / kr.co.wemeet.medieat

정지된 `com.checkyak.app.official` 은 이의신청이 거부되어 복구 불가. 구글이 "새로운 패키지
이름과 앱 이름으로 재제출하라"고 명시했으므로 **신규 앱으로 갈아탔다** (2026-09-01).

| 항목 | 값 |
|---|---|
| 패키지 / namespace | `kr.co.wemeet.medieat` |
| 앱 이름 | `메디잇(MediEat)` — Play 등록명과 `strings.xml` 이 한 글자도 달라선 안 된다 |
| 서명 키 | `android/app/medieat-release-key.jks` (`CN=MediEat`), 자격증명은 `android/keystore.properties` (git 미추적) |
| API | `https://medieat.wemeet.co.kr/api` (Coolify) |
| 웹 | `https://app.medieat.wemeet.co.kr` (Vercel) — 개인정보처리방침·약관·공유 결과 페이지 |
| AdMob 앱 ID | `ca-app-pub-1584652684739090~8971019291` — **AndroidManifest 와 `src/config/admob.js` 를 항상 함께** 바꿀 것 (불일치 시 시작 즉시 크래시) |

되돌리면 안 되는 것들 (전부 정지·거부 사유와 직결):
- `applicationId`/`namespace` 를 바꿀 때 `MainActivity.java` 의 `package` 선언과 파일 위치를 함께 옮길 것. lint 경고만 나고 빌드는 성공하므로, 반드시 **빌드된 APK 의 dex 에 런처 클래스가 실제로 존재하는지 대조**해야 한다 (versionCode 1~4 가 이걸로 전부 크래시했다).
- 설치 아이콘과 스토어 고해상도 아이콘은 **산출물에서 추출해 대조**할 것. 원본 파일 확인만으로는 부족하다 (적응형 아이콘 배경색이 따로 놀았던 전례).
- 존재하지 않는 제3자 검증 표시("Verified by …") 금지. 건강 앱에서는 "혼동을 야기하는 주장" 위반이다.
- 관리자 콘솔은 앱 번들에서 제외 상태를 유지할 것 (`build:app`). 포함되면 Play "앱 액세스 권한"에 로그인 영역을 신고해야 하고, 심사자에게 전체 사용자 건강정보 열람 계정을 넘겨야 한다.
- `checkyak_device_id` 등 localStorage 키는 **의도적으로 구 이름 유지**. 바꾸면 기존 웹 사용자의 기기 ID가 새로 발급되어 서버측 이력이 끊긴다.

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
| 2026-09-01 | 정지 해제 거부 → 신규 앱 전환: 패키지 `kr.co.wemeet.medieat`, 앱명 메디잇(MediEat), 신규 서명키, 도메인 `medieat.wemeet.co.kr`(API)/`app.medieat.wemeet.co.kr`(웹), AdMob 신규 ID, 허위 검증 배지 제거, 방침·약관 정정 | `android/**`, `src/**`, `backend/src/**`, `capacitor.config.ts`, `.env.production` | 구글이 신규 패키지·앱명으로만 재제출 가능하다고 통보 |
| 2026-09-01 | 앱 번들에서 관리자 콘솔 제외(`build:app` + `__ADMIN_ENABLED__`), `cleartext`/`allowMixedContent` 제거 | `vite.config.js`, `src/App.jsx`, `scripts/build-app.mjs`, `capacitor.config.ts` | Play 앱 액세스 권한 신고 회피 + 사전 출시 보고서 경고 제거 |
