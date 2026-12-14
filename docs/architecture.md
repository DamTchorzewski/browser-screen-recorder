# Architecture

How FrameCraft is built and why. The reasons for each choice are in [adr/](adr/); the roadmap is in
[plan.md](plan.md), what works today in [status.md](status.md).

## The shape

FrameCraft is a static single-page app. There is no server: the browser records, stores, renders and encodes
([ADR 0001](adr/0001-browser-only-vue-app.md)).

```
src/
  app/            routes, the shell (rail, skip link, theme), the router
  components/     shared UI: BrandMark, StageFrame, ThemeSwitch; ui/ = shadcn-vue components
  features/
    recorder/     capture, MediaRecorder chunks → OPFS, permissions UX
    editor/       timeline, inspector, preview player
    export/       render pipeline + encoders + muxers
    projects/     list, storage quota, import/export
    presets/      schema, gallery, import/export
  engine/         framework-free TypeScript, unit-tested
    compositor/   WebGL2 renderer: background, window frame, shadow, zoom, cursor, blur
    timeline/     data model: tracks, segments, keyframes, speed map, time remapping
    analysis/     workers: cursor tracker, activity and idle detection, silence detection
    codec/        WebCodecs encode/decode, Mediabunny mux/demux, GIF
  stores/         Pinia (preferences; project and editor state)
  db/             Dexie schema (projects, presets, metadata); media in OPFS
  lib/            small pure helpers (formatting, capability probe, theme)
  styles/         main.css: the tokens (light and dark) and Tailwind
```

Folders appear with the milestone that needs them. Since M1: `engine/storage/` (the OPFS media store,
[ADR 0003](adr/0003-store-recordings-as-chunks-in-opfs.md)), `db/schema.ts`, `features/recorder/` (capture, the
recording session, the setup form) and `features/projects/` (the repository, the raw player).

## Recording

1. `captureStreams` asks for the screen first (while the click still counts as a gesture), then the camera and the
   microphone; the system audio and the microphone are mixed with Web Audio into the screen stream.
2. After the countdown, `RecordingSession` starts one `MediaRecorder` per track with a 1 s timeslice and writes each
   chunk to OPFS in order; after each screen chunk the measured duration is saved to the project.
3. Stop waits for the last chunks, marks the project `ready` with its size and a thumbnail, and opens it.
4. On the next visit to the project list, a project still marked `recording` becomes `interrupted` (or is removed
   when it has no chunk).

## Rules

- **One render function** draws a frame from (project state, time). The preview and the export call the same
  compositor, so what you see is what you export.
- **`engine/` never imports Vue.** It is tested with Vitest without a browser where possible; the WebGL and
  WebCodecs parts are covered by the e2e tests in Chromium.
- **Heavy work runs in workers** (analysis, export) through Comlink; the UI thread only draws the preview.
- **Media in OPFS, metadata in IndexedDB.** A recording is written chunk by chunk while it runs, so a crash loses at
  most a few seconds.
- **Nothing leaves the browser.** The CSP allows `connect-src 'self'` only, and every e2e test fails on a request to
  another host (`blockExternalRequests` in `tests/e2e/helpers.ts`).

## Hosting and headers

`firebase.json` is the one source of the response headers (CSP, `Permissions-Policy`, caching, the SPA rewrite).
`vite preview` reads the same file (`vite.config.ts`), so the e2e tests run under the production CSP.
