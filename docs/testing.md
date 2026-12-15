# Testing

How the tests are organised and run. When they run (pull request, `main`, tags) is in
[deployment.md](deployment.md); the standard is `reops/standards/testing.md`.

## Unit tests: `pnpm test`

Vitest with jsdom, next to the code (`src/lib/format.ts` → `src/lib/format.test.ts`). They cover the logic without a
browser: formatting, the capability probe, the theme, the token contrast (WCAG ratios read from `main.css`), and
from M1 on the timeline model, the compositor layout math, the analysis algorithms and the schemas. The cursor
tracker is measured on seeded synthetic desktops (`src/engine/analysis/testing/synthetic.ts`, ADR 0007): the test
prints accuracy, ghosts, clicks found and milliseconds per frame for each. The Smart Blur box tracker is measured
the same way on moving-box fixtures (`src/engine/analysis/testing/moving-box.ts`, ADR 0008): mean error under
1.5 px, at most 4 px, the true box covered at least 80 % on every frame. Presets round-trip (style → JSON →
style) and the published JSON Schema is compared with the Zod schema. IndexedDB is
provided by `fake-indexeddb` (`src/test-setup.ts`).

## End-to-end tests: `pnpm test:e2e`

Playwright in `tests/e2e/`, against the production build served by `vite preview` with the production headers
(CSP and `Permissions-Policy` from `firebase.json`). Four projects: `desktop` (1440 × 900) and `mobile` (Pixel 7) run the specs (mobile skips `browsers.spec.ts`); `firefox` and `webkit` run
`browsers.spec.ts`. The service worker is blocked except in `pwa.spec.ts`.
Chromium runs with fake media devices (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`,
`--auto-select-desktop-capture-source`), so recording works without a prompt or a camera.

| File                     | Proves                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `helpers.ts`             | `ROUTES`, `trackErrors(page)`, `blockExternalRequests(page)`, `recordClip(page)`                                                                                                                      |
| `smoke.spec.ts`          | every route answers 200 with one visible `<h1>`, no console error, no horizontal scroll, **no request to another host**; the skip link                                                                |
| `a11y.spec.ts`           | axe, WCAG 2.2 AA, light and dark, every route                                                                                                                                                         |
| `reduced-motion.spec.ts` | no running animation with `prefers-reduced-motion: reduce`                                                                                                                                            |
| `record.spec.ts`         | records 5 s of the fake screen, camera and microphone, reloads, plays it back, lists and deletes it (desktop only)                                                                                    |
| `compositor.spec.ts`     | the inspector restyles the preview (pixels read back from the canvas), 9:16, the camera, blur and image backgrounds; the style survives a reload                                                      |
| `timeline.spec.ts`       | split, cut, undo and redo, 2× speed and a zoom aimed with the keyboard; axe in both themes; the exported MP4 is as long as the cut; the edit survives a reload                                        |
| `auto-zoom.spec.ts`      | a canvas desktop with a real arrow is recorded, Auto-zoom finds its two clicks and adds two zooms in one undo step; axe                                                                               |
| `smart-blur.spec.ts`     | a canvas desktop with a sliding e-mail address is recorded; a blur box is placed on it, Follow content keeps it on the address at 2, 3 and 3.8 s and the text is gone from the preview; pixelate; axe |
| `presets.spec.ts`        | an invalid preset file is refused with the field named; a valid one is listed, downloaded byte-equal as JSON and deleted; Shorts applied in the editor sets 9:16 and the export; Save this look; axe  |
| `quiet-cut.spec.ts`      | a canvas desktop that stands still for four seconds is recorded; Cut quiet parts cuts one part of 2.4-4.6 s in one undo step, finds nothing new on a second run; axe                                  |
| `pwa.spec.ts`            | the manifest and its icons; after one visit the app reloads offline and opens `/record` and `/presets` from the service worker; axe                                                                   |
| `browsers.spec.ts`       | in Firefox and WebKit (and desktop Chromium): every route without errors or outside requests; the record page says what the browser lacks (screen sound, screen capture)                              |
| `export.spec.ts`         | MP4 and WebM exports demuxed in Node with Mediabunny (size, frame count, duration, audio), played in the browser with the styled frame read back; a looping GIF; cancelling a 4K export               |
| `theme.spec.ts`          | the theme switch applies at once and survives a reload                                                                                                                                                |

There is no `cookies.spec.ts`: the app sets no cookie and asks for no consent ([decisions.md](decisions.md)); the
"no network" assertion in the smoke test replaces it.

The first run needs the browsers: `pnpm exec playwright install chromium firefox webkit`.

## Performance

Measured on 2026-12-15 against the production build (`pnpm preview`), a 1080p recording:

| Machine                                    | Preview                      | 1080p60 export (render + encode) |
| ------------------------------------------ | ---------------------------- | -------------------------------- |
| desktop, RTX 5070 Ti, Chrome (ANGLE D3D11) | at the display rate (165 Hz) | 219 frames/s, 3.6× real time     |
| no GPU (SwiftShader, software WebGL)       | n/a                          | 8 frames/s                       |

The compositor needs a GPU: every laptop GPU of the last years runs WebGL2 in hardware; on software WebGL export
still finishes, slowly. Size budget: `scripts/postbuild.mjs` (whole build 8 MB, entry JS 350 kB).
