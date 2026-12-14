# FrameCraft plan

Roadmap from an empty repository to the public `v1.0.0`, written on 2026-12-14 before any code. The decisions here are
the starting point; each architecture choice becomes an ADR in `docs/adr/` when it is built. Standards:
`reops/standards/` (above all `open-source.md`, `git.md`, `workflows.md`, `testing.md`, `accessibility.md`).

## Product

**FrameCraft** is a local-first, open-source screen recorder and studio that runs in the browser: record the screen,
camera and microphone, and get a polished video (background, padding, rounded window, shadow, smooth cursor, automatic
zoom on activity, blurred secrets) exported as MP4, WebM or GIF without uploading anything.

- Repository: `browser-screen-recorder`, MIT, holder DamReboot IT Damian Chabracki, private until `v1.0.0`.
- About: `Local-first, open-source screen recorder & studio beautifier. Auto-zoom, smart blur, and WebCodecs export right in your browser.`
- Topics: `vue3`, `typescript`, `screen-recorder`, `webcodecs`, `video-editor`, `local-first`, `pinia`, `canvas`,
  `webgl`, `mediabunny`, `open-source`, `productivity`.
- Competes with: Screen Studio (paid, macOS only), Cap, Tella, Loom. The edge: free, cross-platform (any Chromium
  browser, then Firefox and Safari), nothing leaves the machine, presets per platform.
- Live demo: `framecraft.damreboot.pl` on Firebase Hosting (headers are needed, GitHub Pages cannot set them).

## Scope of v1.0

**Must-have (market standard)**

1. Recording: screen / window / tab (`getDisplayMedia`), optional camera bubble and microphone + system audio, countdown,
   pause/resume, recording stored chunk by chunk so a crash loses at most a few seconds.
2. Studio look: background (gradients, images, blur of the wallpaper), padding, corner radius, shadow, aspect presets
   (16:9, 9:16, 1:1, 4:5), camera bubble position and shape.
3. Cursor: smoothed path, size, click highlight, hide when idle (from cursor detection, below).
4. Export: MP4 (H.264/AAC, AV1 where supported), WebM (VP9/Opus), GIF; resolution and frame-rate presets; progress and
   cancel; hardware encoding through WebCodecs.
5. Projects saved locally (offline), reopened later, with a project list and storage usage.

**Killer features**

1. **Auto-zoom**: zoom segments generated from activity (cursor position and clicks detected in the frames, plus motion
   regions), editable on the timeline; manual zoom keyframes with easing.
2. **Mini timeline editor**: trim, cut, split, speed up segments (1.5×/2×/4×), silence and idle detection that
   proposes the cuts.
3. **Smart Blur**: blur or pixelate regions that follow the content (tracked rectangle), plus a "hide text" mode for
   e-mail-like patterns detected by OCR (stretch, behind a flag).
4. **Presets (JSON)**: export/import a style (YouTube, LinkedIn/X, Shorts) validated by a schema; built-in gallery.
5. **Works offline as a PWA**, installable, no account.

**Not in v1.0**: cloud sharing, collaboration, a desktop wrapper, AI voice-over, transcription-based editing (ideas for
`1.x`).

## The honest technical constraint: the cursor

A web page cannot read the mouse position over other applications. Screen Studio gets it from macOS; we cannot. So:

- The capture keeps the cursor in the video (`cursor: "always"`), and a **cursor tracker** in a Web Worker finds it in
  each frame (motion + template matching against the common OS cursors, refined by optical flow), producing the cursor
  path and the clicks (cursor stops + click-like change). Its accuracy is measured on a fixture set of recordings in CI.
- When the user records a **browser tab**, an optional companion **browser extension** (stretch, `1.x`) records exact
  pointer events.
- Manual keyframes always work. ADR 0002 records this.

## Architecture

```
src/
  app/            routes, layout, shell (Vue Router), PWA
  features/
    recorder/     capture, MediaRecorder chunks → OPFS, permissions UX
    editor/       timeline, inspector, preview player
    export/       render pipeline + encoders + muxers
    projects/     list, storage quota, import/export
    presets/      schema, gallery, import/export
  engine/         framework-free TypeScript, unit-tested
    compositor/   WebGL2 renderer: background, window frame, shadow, zoom transform, cursor, blur (shaders)
    timeline/     data model: tracks, segments, keyframes, speed map, time remapping
    analysis/     workers: cursor tracker, activity/idle detection, silence detection
    codec/        WebCodecs encode/decode, Mediabunny mux/demux, GIF (gifenc), ffmpeg.wasm fallback (lazy)
  stores/         Pinia (project, editor, preferences)
  db/             Dexie schema (projects, presets, metadata); media in OPFS
```

- One **render function** draws a frame from (project state, time): the preview and the export use the same compositor,
  so what you see is what you export. The preview runs in `requestVideoFrameCallback`; the export decodes, renders and
  encodes frame by frame in a worker with `OffscreenCanvas`.
- Konva (vue-konva) only for the interactive overlays in the editor (blur boxes, crop, camera bubble handles), not for
  the frame rendering (WebGL is needed for 4K at 60 fps).
- Media lives in OPFS (large files, streaming writes); metadata in IndexedDB through Dexie.

## Stack (check the current versions when bootstrapping)

Vue 3.5+ (Composition API, `<script setup>`, TypeScript strict), Vite, Pinia, Vue Router, VueUse, Tailwind CSS 4 +
shadcn-vue (reka-ui), Dexie, **Mediabunny** (the successor of `mp4-muxer`/`webm-muxer`, which are deprecated), WebCodecs,
WebGL2 (own shaders; WebGPU later), Konva / vue-konva, Comlink for the workers, Zod for the preset and project schemas,
gifenc, `@ffmpeg/ffmpeg` only as a lazy fallback (single-thread build, so no cross-origin isolation is required),
vite-plugin-pwa. Tests: Vitest (+ browser mode for the WebGL/WebCodecs parts), Playwright with fake media devices
(`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`, a fixture `.y4m`).

## Standards departures (to write in the README)

- `Permissions-Policy` allows `display-capture`, `camera`, `microphone` for `self` (the product needs them).
- No cookies, no consent banner (nothing optional is stored remotely); `cookies.spec.ts` is replaced by a
  "no network" test proving nothing leaves the browser during record and export.

## Milestones

Each milestone is one working branch and one pull request into `develop` (`standards/git.md`), tagged `v0.<n>.0` after
its release PR.

| #   | Branch                    | Delivers                                                                                                                                                                                    | Done when                                                                  |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| M0  | `chore/bootstrap`         | repo per standards (package.json, husky, commitlint, ESLint, Prettier, Vitest, Playwright, CI, `.github/` community files, docs skeleton, ADR 0001), design tokens, app shell, empty states | `pnpm check` and CI green; README skeleton                                 |
| M1  | `feat/recorder`           | capture screen/camera/mic, chunks to OPFS, project saved in Dexie, playback of the raw recording                                                                                            | e2e with fake devices records 5 s and reopens it after reload              |
| M2  | `feat/compositor`         | WebGL2 compositor: background, padding, radius, shadow, aspect presets, camera bubble; inspector panel                                                                                      | preview at 60 fps for 1080p on a mid laptop; unit tests of the layout math |
| M3  | `feat/export`             | WebCodecs + Mediabunny MP4/WebM, GIF, progress, cancel, audio mix                                                                                                                           | exported file plays in VLC and browsers; duration and frame count tested   |
| M4  | `feat/timeline-editor`    | timeline: trim, cut, split, speed segments, keyframed zoom, undo/redo                                                                                                                       | editing ops unit-tested; e2e cuts and exports                              |
| M5  | `feat/auto-zoom`          | cursor tracker + activity detection → suggested zoom segments, smoothed cursor, click highlights                                                                                            | tracker accuracy ≥ 90 % on the fixture set                                 |
| M6  | `feat/smart-blur-presets` | tracked blur regions, presets schema + gallery + import/export                                                                                                                              | preset round-trip test; blur follows a moving box fixture                  |
| M7  | `chore/launch`            | performance, a11y (axe light/dark), PWA, Firefox/Safari fallbacks, README with hero GIF, social preview, docs, `v1.0.0`                                                                     | `open-source.md` launch checklist complete                                 |

## Risks

| Risk                                          | Answer                                                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| cursor detection is unreliable on some themes | template set per OS, user can correct the path, manual keyframes              |
| browser differences (Safari, Firefox)         | feature detection with a clear message; Chromium is the full target in `v1.0` |
| memory use on long 4K recordings              | OPFS streaming, frame-by-frame export, `VideoFrame.close()` audited in tests  |
| codec support varies                          | `VideoEncoder.isConfigSupported` probing, automatic fallback H.264 → VP9      |

## Owner steps

Create the Firebase project and the `framecraft.damreboot.pl` DNS record; GitHub settings from
`docs/repository.md`; switching to public at the launch.
