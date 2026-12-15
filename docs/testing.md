# Testing

How the tests are organised and run. When they run (pull request, `main`, tags) is in
[deployment.md](deployment.md); the standard is `reops/standards/testing.md`.

## Unit tests: `pnpm test`

Vitest with jsdom, next to the code (`src/lib/format.ts` → `src/lib/format.test.ts`). They cover the logic without a
browser: formatting, the capability probe, the theme, the token contrast (WCAG ratios read from `main.css`), and
from M1 on the timeline model, the compositor layout math, the analysis algorithms and the schemas. The cursor
tracker is measured on seeded synthetic desktops (`src/engine/analysis/testing/synthetic.ts`, ADR 0007): the test
prints accuracy, ghosts, clicks found and milliseconds per frame for each. IndexedDB is
provided by `fake-indexeddb` (`src/test-setup.ts`).

## End-to-end tests: `pnpm test:e2e`

Playwright in `tests/e2e/`, against the production build served by `vite preview` with the production headers
(CSP and `Permissions-Policy` from `firebase.json`). Two projects: `desktop` (1440 × 900) and `mobile` (Pixel 7).
Chromium runs with fake media devices (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`,
`--auto-select-desktop-capture-source`), so recording works without a prompt or a camera.

| File                     | Proves                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `helpers.ts`             | `ROUTES`, `trackErrors(page)`, `blockExternalRequests(page)`, `recordClip(page)`                                                                                                        |
| `smoke.spec.ts`          | every route answers 200 with one visible `<h1>`, no console error, no horizontal scroll, **no request to another host**; the skip link                                                  |
| `a11y.spec.ts`           | axe, WCAG 2.2 AA, light and dark, every route                                                                                                                                           |
| `reduced-motion.spec.ts` | no running animation with `prefers-reduced-motion: reduce`                                                                                                                              |
| `record.spec.ts`         | records 5 s of the fake screen, camera and microphone, reloads, plays it back, lists and deletes it (desktop only)                                                                      |
| `compositor.spec.ts`     | the inspector restyles the preview (pixels read back from the canvas), 9:16, the camera, blur and image backgrounds; the style survives a reload                                        |
| `timeline.spec.ts`       | split, cut, undo and redo, 2× speed and a zoom aimed with the keyboard; axe in both themes; the exported MP4 is as long as the cut; the edit survives a reload                          |
| `auto-zoom.spec.ts`      | a canvas desktop with a real arrow is recorded, Auto-zoom finds its two clicks and adds two zooms in one undo step; axe                                                                 |
| `export.spec.ts`         | MP4 and WebM exports demuxed in Node with Mediabunny (size, frame count, duration, audio), played in the browser with the styled frame read back; a looping GIF; cancelling a 4K export |
| `theme.spec.ts`          | the theme switch applies at once and survives a reload                                                                                                                                  |

There is no `cookies.spec.ts`: the app sets no cookie and asks for no consent ([decisions.md](decisions.md)); the
"no network" assertion in the smoke test replaces it.

The first run needs the browser: `pnpm exec playwright install chromium`.
