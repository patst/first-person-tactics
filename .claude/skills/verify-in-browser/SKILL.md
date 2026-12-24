---
name: verify-in-browser
description: Look at the running game in a real browser (desktop and phone) to check visual or input changes — rendering, lighting, camera, HUD layout, touch controls. Use after changing src/render/, src/ui/, src/app/input.ts, assets or styles, and before claiming a visual change works.
---

# Verify in the browser

1. Build and serve the game:
   ```bash
   npm run build
   npx vite preview --port 4173 --strictPort &
   ```
2. Take screenshots on desktop (1280×800) and a phone (Pixel 7):
   ```bash
   npm run screenshot -- "http://localhost:4173/" screenshots
   ```
   If Playwright can't find Chromium, set `PW_CHROMIUM_PATH`.
3. Open `screenshots/desktop.png` and `screenshots/mobile.png` and check:
   - the scene renders (not a blank, black or washed-out canvas), lighting and shadows look plausible, the HUD doesn't cover the crosshair area;
   - text is readable and buttons are at least 44 px on the phone;
   - the script reports no page errors.
4. For interaction checks, write a short Playwright script or an e2e test using the helpers in `e2e/helpers.ts` (`holdTouch`, `getState`). Drive the game through real input only; `window.__fpt` is read-only.
   Headless Chromium renders WebGL in software: judge looks from screenshots, performance only on a real device.
5. Stop the preview server when done. Screenshots are git-ignored; don't commit them.
