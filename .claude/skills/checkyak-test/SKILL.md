---
name: checkyak-test
description: Scaffold and run automated tests for CheckYak — frontend (Vitest/Jest + React Testing Library), E2E (Playwright), and backend (Jest + Supertest). Use when asked to add tests, set up a test suite, write a unit/integration/E2E test, or check test coverage. The project currently has ZERO real tests.
---

# Testing CheckYak

Current reality (verified): there is **no test infrastructure**. The root `package.json` has only `dev`/`build`/`preview` — no `test` script. The backend `npm test` is a stub (`echo "Error: no test specified" && exit 1`). There is no coverage anywhere. So "tests pass" is never valid evidence until you add a real suite here.

## Frontend unit/component tests (recommend Vitest)

This is a Vite project, so **Vitest** shares the Vite config and is the lowest-friction choice:

```bash
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom
```

- Add `"test": "vitest"` to `package.json` scripts (this also flips the `checkyak-qa` gate's test check from SKIP to a real gate automatically).
- Configure `test: { environment: 'jsdom' }` in `vite.config.js`.
- Co-locate tests as `src/**/<name>.test.{ts,tsx,jsx}`.

Start with the highest-risk, pure-logic units first:
- Zustand stores in `src/store/*.ts` (`analysisStore`, `authStore`, `medicineStore`) — especially any auth restore / token-expiry logic.
- `src/services/api.ts` / `adminApi.ts` helpers (mock axios).
- `src/utils/deviceId.ts` (onboarding/profile persistence).

## E2E tests (Playwright)

```bash
npm install -D @playwright/test
npx playwright install
```

First spec = the core flow: `/` IntroSplash → `/profile` → `/select` → `/main` → `/medicine`. Point `baseURL` at `http://localhost:5173` and start the dev server via Playwright's `webServer` config. (Native Capacitor flows can't be covered by web E2E — note that limit.)

## Backend tests (Jest + Supertest)

Backend (NestJS) has none. Add:

```bash
cd backend && npm install -D jest ts-jest supertest @types/supertest @types/jest
```

Replace the `test` stub in `backend/package.json`. Test the highest-risk modules first: `auth` (JWT/expiry), `ai` (Gemini error/fallback paths), `food`/`medicine` analysis endpoints.

## Running

- Frontend: `npm test` (after wiring Vitest).
- E2E: `npx playwright test`.
- Backend: `cd backend && npm test`.

## Rule

A test that does not assert real behavior is worse than none — it manufactures false confidence. Every test must fail if the behavior it covers breaks. Show it passing **and** failing-when-broken before declaring coverage.
