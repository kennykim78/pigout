---
name: checkyak-run
description: Launch the CheckYak hybrid app locally — frontend (Vite) and/or backend (NestJS) — and confirm it serves. Use when asked to run, start, serve, or smoke-test the CheckYak app, or to verify a change in the real running app.
---

# Running CheckYak locally

CheckYak is a two-process app — a Vite/React frontend (also packaged as a Capacitor Android app) and a NestJS backend.

## Backend (NestJS, port 3001)

```bash
cd backend
npm install          # first run only
npm run start:dev    # nodemon + ts-node, watches src/, serves :3001
```

- Entry: `backend/src/main.ts`. CORS allow-list + port (`process.env.PORT || 3001`) live there; `*.vercel.app` origins are allowed for prod.
- Requires `backend/.env` with Supabase keys, Gemini key, `PORT=3001` (see `backend/.env.example`).
- Build check (no run): `cd backend && npm run build` (tsc) — must exit 0.

## Frontend (Vite, port 5173)

```bash
npm install          # first run only
npm run dev          # vite --host (LAN-accessible)
```

- The frontend talks to the backend via `VITE_API_URL`.
  - `.env.development` points at `http://192.168.0.4:3001/api` (a LAN IP, for on-device testing). If the backend is on localhost, set `VITE_API_URL=http://localhost:3001/api` in `.env.local` before `npm run dev`.
- Production build + preview: `npm run build && npm run preview`.

## Smoke-test sequence

1. Start backend, wait for it to log `[BOOT] app.listen resolved`.
2. Start frontend `npm run dev`.
3. Open `http://localhost:5173` — expect IntroSplash (`/`) → onboarding redirect.
4. To verify a specific change, follow the flow: `/` IntroSplash → `/profile` → `/select` → `/main` → `/medicine`.

## Android / Capacitor (native)

The web build is wrapped with Capacitor 8 for Android. Local web dev does NOT exercise native plugins (camera, admob, microphone permission, share). To test native:

```bash
npm run build
npx cap sync android
npx cap open android      # build/run from Android Studio, or use an APK
```

A web `npm run dev` cannot verify native behavior — say so when a change touches a Capacitor plugin.

## Notes

- Run the two processes in **separate background shells**; do not chain them with `&&` (the dev server blocks).
- If CORS errors appear, check the origin allow-list in `backend/src/main.ts`.
- **Deployment is frozen** (Vercel + Koyeb, git-linked) — local run never touches deploy config.
- When the goal is just "does it build", prefer the build checks (or `checkyak-qa`) over launching both servers.
