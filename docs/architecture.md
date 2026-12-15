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
recording session, the setup form) and `features/projects/` (the repository). Since M2: `engine/compositor/` (the
style schema, the layout math, the WebGL2 renderer, [ADR 0004](adr/0004-one-pass-webgl2-compositor.md)) and
`features/editor/` (the preview, the inspector, the style state). Since M3: `engine/codec/` (export settings, the
export job, the GIF writer) and `features/export/` (the worker, the dialog,
[ADR 0005](adr/0005-export-in-a-worker-to-opfs.md)). Since M4: `engine/timeline/` (the edit model and audio
retiming, [ADR 0006](adr/0006-cut-as-segments-of-source-time.md)). Since M6: `engine/timeline/blur.ts`,
`engine/analysis/box-tracker.ts` and `features/presets/` (schema, gallery, the user's presets,
[ADR 0008](adr/0008-tracked-blur-regions-and-json-presets.md)).

## Recording

1. `captureStreams` asks for the screen first (while the click still counts as a gesture), then the camera and the
   microphone; the system audio and the microphone are mixed with Web Audio into the screen stream.
2. After the countdown, `RecordingSession` starts one `MediaRecorder` per track with a 1 s timeslice and writes each
   chunk to OPFS in order; after each screen chunk the measured duration is saved to the project.
3. Stop waits for the last chunks, marks the project `ready` with its size and a thumbnail, and opens it.
4. On the next visit to the project list, a project still marked `recording` becomes `interrupted` (or is removed
   when it has no chunk).

## The studio look

1. A project's `style` (Dexie, `ProjectStyle` in `engine/compositor/style.ts`) holds the aspect, background
   (gradient, colour, image from the `assets` table, or the blurred recording), padding, corners, shadow and the
   camera bubble. Lengths are points (1/1080 of the output's shorter side); `parseStyle` repairs a stored style
   field by field.
2. `computeLayout` turns a style and the sizes into rectangles; `Compositor.render` draws them in one shader pass.
3. The editor keeps the style in memory, redraws on the next animation frame after an edit, and saves 300 ms after
   the last change.

## Editing

1. A project's `edit` holds the kept segments (source start, end, speed) and the zooms; `parseEdit` falls back to
   the whole recording and repairs overlaps.
2. `useProjectEdit` keeps the edit with an undo stack of snapshots and saves 300 ms after the last change.
3. The preview plays the source video and, on every frame, jumps over cuts, sets the segment's speed and passes the
   zoom (`zoomAt`) to the compositor. The export maps each output frame to its source time and retimes the sound.
4. Cut quiet parts decodes the screen once more in `analysis.worker.ts` (`analyseActivity`: motion at 320 px wide
   and loudness, every 0.2 s), finds the still and silent stretches (`findQuietSpans`) and cuts them out of the
   kept segments as one undo step (`withQuietCut`, ADR 0009).

## Auto-zoom and the cursor

1. Auto-zoom decodes the screen track at 720 p and 10 fps in `analysis.worker.ts` and runs the `CursorTracker`
   (`engine/analysis`) on every frame; `buildTrack` keeps the positions and clicks as `Project.cursor`, once.
2. `suggestZooms` groups the clicks into zooms; they join the edit as one undo step (ADR 0007).
3. With a track, `CursorFrames` gives the compositor the smoothed cursor, the box to paint the recorded one out
   of and the click ring for every frame, in the preview and the export alike; the style's `cursor` switches them.
   With `hideIdle` the drawn cursor is left out after 1.5 s at rest (`restingFor`) and comes back on a move or a
   click; the arrow is the shape tracked, other shapes stay as recorded.

## Smart Blur and presets

1. A blur region is part of the edit (`blurs`): a box in fractions of the recording, still or with a key every
   0.1 s. `blursAt` gives the compositor the regions of a moment; the shader pixelates or blurs inside each box,
   in the preview and the export alike.
2. Follow content sends the region's time to `analysis.worker.ts`, which decodes it at 540 p and 10 fps and runs
   `BoxTracker` forwards and backwards from where the box was placed; the keys join the edit as one undo step.
3. Hide private text asks the browser's `TextDetector` for the lines in the frame on screen and blurs those that
   look like an address, a number or a key (`sensitiveBoxes`).
4. A preset (`features/presets/schema.ts`) carries the portable part of a style and optional export settings.
   The gallery is the seven built-ins plus the user's own (Dexie `presets`); applying one sets the project style
   and the shared export settings (`useExportSettings`). Files are `*.framecraft.json`, checked against
   `/schemas/preset-v1.json`.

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

## Offline and updates

`vite-plugin-pwa` (Workbox, `generateSW`) precaches the whole build, about 2.8 MB, and serves the app shell for
every navigation, so the app opens and records without a connection after one visit. `UpdatePrompt.vue` registers
the worker and, when a new build is waiting, offers Reload instead of taking over: a recording or an export is
never reloaded away. `sw.js` and the HTML are `no-cache` (firebase.json), hashed assets are cached for a year.
`dist/version.json` (`version`, `commit`) is not precached: the post-deploy check reads it from the network.

## Browsers

Chromium (Chrome, Edge) is the full target. `lib/capabilities.ts` probes each feature without a prompt and the
record page lists what is missing and what that costs: Firefox and Safari share no sound with the screen (the
switch is off, with the reason), and a browser without WebCodecs keeps and plays recordings but cannot export or
analyse them (the export dialog says so). `browsers.spec.ts` runs every page in Firefox and WebKit.
