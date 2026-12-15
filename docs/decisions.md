# Decisions

The index of architecture decision records in [adr/](adr/) and the decisions that are not about architecture, with
the date and the reason. A changed decision gets a new row; the old one says it was replaced.

## Architecture decision records

| #                                                                  | Decision                                                                | Status   |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- | -------- |
| [0001](adr/0001-browser-only-vue-app.md)                           | Browser-only Vue 3 app with no server                                   | accepted |
| [0002](adr/0002-track-the-cursor-from-the-video.md)                | Keep the cursor in the capture and track it from the frames             | accepted |
| [0003](adr/0003-store-recordings-as-chunks-in-opfs.md)             | Store each recording as one-second chunk files in OPFS                  | accepted |
| [0004](adr/0004-one-pass-webgl2-compositor.md)                     | Draw each frame in one WebGL2 pass; style lengths in points             | accepted |
| [0005](adr/0005-export-in-a-worker-to-opfs.md)                     | Export frame by frame in a worker, streamed to OPFS                     | accepted |
| [0006](adr/0006-cut-as-segments-of-source-time.md)                 | The cut as segments of source time, with snapshot undo                  | accepted |
| [0007](adr/0007-masked-template-tracker-and-synthetic-fixtures.md) | Masked template matching for the cursor, measured on synthetic fixtures | accepted |
| [0008](adr/0008-tracked-blur-regions-and-json-presets.md)          | Blur regions tracked by template matching; presets as versioned JSON    | accepted |
| [0009](adr/0009-quiet-parts-from-motion-and-loudness.md)           | Find quiet parts from screen motion and sound loudness                  | accepted |

## Other decisions

| Date       | Decision                                                                                                                                       | Why                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 2026-12-14 | MIT license, holder DamReboot IT Damian Chabracki; repository private until `v1.0.0`                                                           | the owner's open-source standard                                                                  |
| 2026-12-14 | `Permissions-Policy` allows `display-capture`, `camera`, `microphone` for `self` (standard: all off)                                           | recording is the product; every other feature stays off                                           |
| 2026-12-14 | no cookies and no consent banner; `cookies.spec.ts` replaced by a "no network" assertion in every e2e                                          | nothing optional is stored remotely; the only storage is the user's own data and the theme choice |
| 2026-12-14 | the app is installable and works offline (service worker), unlike client sites                                                                 | a recorder must work without a connection; the release flow updates the worker (performance.md)   |
| 2026-12-14 | `vite preview` and the e2e web server use port 4181                                                                                            | 4173 is taken by a sibling project running in parallel on the same machine                        |
| 2026-12-14 | TypeScript 6.0, not 7.0                                                                                                                        | `typescript-eslint` 8.75 supports `<6.1`; move to 7 when it does                                  |
| 2026-12-14 | Node 22 in `.nvmrc`, `engines >=22.12`                                                                                                         | Vite 8 needs Node 20.19+ or 22.12+                                                                |
| 2026-12-15 | Design: "Studio Ember" from [DESIGN.md](../DESIGN.md), Geist and Geist Mono, three-column studio; replaces Archivo, cutting mat and crop marks | the owner's concept; see [frontend.md](frontend.md)                                               |
| 2026-12-15 | light `--primary` `#C9304F` instead of DESIGN.md `#D93A5A`                                                                                     | `#D93A5A` is 4.3:1 with white text; `#C9304F` passes 4.5:1                                        |
| 2026-12-15 | text on the ember gradient is ink `#16131D`, not white                                                                                         | white fails 4.5:1 on the coral and pink stops; ink passes on all three                            |
| 2026-12-15 | a separate `--hover` token; `--accent` is the violet selection colour                                                                          | shadcn uses `accent` for hover, DESIGN.md uses it for selection                                   |
| 2026-12-15 | motion-v and vue-konva are added with the first feature that uses them                                                                         | no unused dependencies                                                                            |
| 2026-12-15 | the service worker asks before a new version takes over (`registerType: "prompt"`); e2e specs block it except `pwa.spec.ts`                    | a reload in the middle of a recording or export would lose it; tests stay independent of caching  |
| 2026-12-15 | deploy signs in to Google with Workload Identity Federation, no JSON key; the deploy job waits until the live site serves its commit           | the organisation blocks service account keys; a deploy that never went live must fail the run     |
| 2026-12-15 | Zod runs jitless (`z.config({ jitless: true })`)                                                                                               | its eval probe breaks the CSP (`script-src 'self'`) and Firefox logs it as an error               |
| 2026-12-15 | the drawn cursor hides after 1.5 s at rest (`cursor.hideIdle`, on for new projects, off for older styles)                                      | the plan's "hide when idle"; older projects keep the look they were saved with                    |
| 2026-12-15 | Firefox and Safari: same app, the screen-audio switch off with a reason, export disabled with a reason where WebCodecs is missing              | Chromium is the full target of v1.0 (plan, risks); the others must say plainly what they lack     |
| 2026-12-15 | the tracker follows the standard arrow; other cursor shapes stay as recorded                                                                   | the arrow is what a pointer looks like while it travels and clicks; a caret or hand is left as is |
