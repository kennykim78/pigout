---
name: checkyak-screens
description: Capture every key CheckYak screen at a mobile viewport for visual UI/UX review, using the Playwright MCP browser. Use when asked to screenshot the app, do a design/UI review, verify redesigned screens, or compare layout against the plan. Pairs with checkyak-run (app must be serving).
---

# CheckYak screen capture & UI/UX review

Drives the running CheckYak app through every key screen at a phone viewport, screenshots each, and reports a layout-review summary. Requires the **Playwright MCP** server and the app serving on `http://localhost:5173` (start it with the `checkyak-run` skill first). Use **Chrome DevTools MCP** when the ask is performance/console/accessibility rather than visual layout.

## 0. Preconditions

- Frontend running: `npm run dev` → `http://localhost:5173`. If not up, run the `checkyak-run` skill.
- Playwright MCP tools available (`browser_navigate`, `browser_take_screenshot`, `browser_resize`, `browser_evaluate`, `browser_click`, `browser_type`). If missing, the user must reload the IDE so `.mcp.json` servers connect (and approve them).

## 1. Set a phone viewport

```
browser_resize  width=390 height=844      # iPhone 12/13/14 logical px
```

## 2. Bypass onboarding to reach gated routes

Routes assume a completed profile. `browser_navigate` to `http://localhost:5173` first (so the origin exists), then `browser_evaluate`:

```js
() => {
  localStorage.setItem('pigout_device_id', 'screens-demo-device');
  localStorage.setItem('pigout_onboarding_complete', 'true');
  localStorage.setItem('userProfile', JSON.stringify({ age: 32, gender: 'male' }));
  localStorage.setItem('selectedDiseases', JSON.stringify(['당뇨', '고혈압']));
}
```

(Keys come from `src/utils/deviceId.ts` — `pigout_device_id`, `pigout_onboarding_complete`, `userProfile`, `selectedDiseases`. Confirm there if they change.)

## 3. Capture list — navigate + screenshot each

For each: `browser_navigate` to the URL, wait for content, `browser_take_screenshot` with the filename. For in-page states, `browser_click` the control before the shot.

| Screen | URL / action | filename |
|---|---|---|
| Intro (auto-transition) | `/` (shoot immediately) | `01-intro.png` |
| Profile setup | `/profile` | `02-profile.png` |
| Select option | `/select` | `03-select.png` |
| Main (food analysis home) | `/main` | `04-main.png` |
| My Meds | `/medicine` | `05-medicine.png` |
| Medicine add | `/medicine/add` | `06-medicine-add.png` |
| Medicine quick-result | `/medicine/quick-result` | `07-med-quick.png` |
| Medicine analysis | `/medicine/analysis` | `08-med-analysis.png` |
| Food quick-result | `/food/quick-result` | `09-food-quick.png` |
| Food detail (Result2) | `/result2` | `10-food-detail.png` |
| Settings | `/settings` | `11-settings.png` |
| Terms / Privacy | `/terms`, `/privacy` | `12-terms.png`, `13-privacy.png` |

Pages that need router `state` (quick-result/analysis opened without a prior scan) may render an empty/fallback view — note that rather than treating it as a bug; capture what renders.

## 4. Review each shot

For every screenshot, check against the current design:
- **Brand consistency**: MD3 token palette — `secondary` pink (`#ad1d7d` / `#fe64c1`) for primary actions/active states; neutral grey `primary`. No stray hard-coded hex.
- **Mobile fit**: content within the mobile shell, no overflow, tap targets reasonable, nothing clipped behind any fixed bottom nav.
- **Korean copy**: labels render correctly (no clipping/wrapping breakage on Korean text).
- **Modal flows**: image-source / medicine-alert / share / streaming popups open and dismiss cleanly.

## 5. Report

Produce a compact table: screen → pass/issue → one-line note, with the screenshot filenames. List concrete fixes (file:line where known). Do NOT claim a screen is correct without having actually captured and looked at it — this is the anti-hallucination point of the skill.

## Notes

- Keep the viewport at 390×844 for all shots so comparisons are apples-to-apples.
- This is the web layer only; native Capacitor surfaces (camera sheet, admob) won't appear in a browser — verify those on-device (see `checkyak-run` → Android).
