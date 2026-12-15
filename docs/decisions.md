# Decisions

The index of architecture decision records in [adr/](adr/) and the decisions that are not about architecture, with
the date and the reason. A changed decision gets a new row; the old one says it was replaced.

## Architecture decision records

| #                                                      | Decision                                                    | Status   |
| ------------------------------------------------------ | ----------------------------------------------------------- | -------- |
| [0001](adr/0001-browser-only-vue-app.md)               | Browser-only Vue 3 app with no server                       | accepted |
| [0002](adr/0002-track-the-cursor-from-the-video.md)    | Keep the cursor in the capture and track it from the frames | accepted |
| [0003](adr/0003-store-recordings-as-chunks-in-opfs.md) | Store each recording as one-second chunk files in OPFS      | accepted |
| [0004](adr/0004-one-pass-webgl2-compositor.md)         | Draw each frame in one WebGL2 pass; style lengths in points | accepted |
| [0005](adr/0005-export-in-a-worker-to-opfs.md)         | Export frame by frame in a worker, streamed to OPFS         | accepted |

## Other decisions

| Date       | Decision                                                                                              | Why                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 2026-12-14 | MIT license, holder DamReboot IT Damian Chabracki; repository private until `v1.0.0`                  | the owner's open-source standard                                                                  |
| 2026-12-14 | `Permissions-Policy` allows `display-capture`, `camera`, `microphone` for `self` (standard: all off)  | recording is the product; every other feature stays off                                           |
| 2026-12-14 | no cookies and no consent banner; `cookies.spec.ts` replaced by a "no network" assertion in every e2e | nothing optional is stored remotely; the only storage is the user's own data and the theme choice |
| 2026-12-14 | the app is installable and works offline (service worker), unlike client sites                        | a recorder must work without a connection; the release flow updates the worker (performance.md)   |
| 2026-12-14 | `vite preview` and the e2e web server use port 4181                                                   | 4173 is taken by a sibling project running in parallel on the same machine                        |
| 2026-12-14 | TypeScript 6.0, not 7.0                                                                               | `typescript-eslint` 8.75 supports `<6.1`; move to 7 when it does                                  |
| 2026-12-14 | Node 22 in `.nvmrc`, `engines >=22.12`                                                                | Vite 8 needs Node 20.19+ or 22.12+                                                                |
| 2026-12-14 | Design: one family (Archivo, width axis), cutting-mat light theme, darkroom dark theme, crop marks    | specific to video editing; see [frontend.md](frontend.md)                                         |
