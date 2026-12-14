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

Folders appear with the milestone that needs them; `features/` and `engine/` are filled from M1 on.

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
