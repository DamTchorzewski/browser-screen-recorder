# Status

What works, per milestone of [plan.md](plan.md). As of 2026-12-16.

| Milestone | Branch                    | State  | Notes                                                                                                                        |
| --------- | ------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| M0        | `chore/bootstrap`         | merged | tooling, CI, community files, docs, design tokens, app shell                                                                 |
| M1        | `feat/recorder`           | merged | screen, camera, mic and screen sound → OPFS chunks; countdown, pause; projects; raw playback                                 |
| M2        | `feat/compositor`         | merged | WebGL2 compositor, inspector; 1080p60 rendered and encoded at 3.6× real time on a GPU ([testing.md](testing.md#performance)) |
| M3        | `feat/export`             | merged | MP4 (H.264/AV1 + AAC), WebM (VP9 + Opus), GIF; 720p-4K, 24/30/60 fps; progress, cancel                                       |
| Design    | `feat/design-system`      | merged | Studio Ember tokens, Geist, three-column studio, timeline look                                                               |
| M4        | `feat/timeline-editor`    | merged | split, trim, cut, speed, eased zooms aimed on the stage, undo; Cut quiet parts (M7, ADR 0009)                                |
| M5        | `feat/auto-zoom`          | merged | cursor tracker (≥ 90 % on the fixtures), clicks, Auto-zoom, smooth cursor, click rings, hide when still                      |
| M6        | `feat/smart-blur-presets` | merged | tracked blur and pixelate regions, Hide text (browser text detector), presets gallery, JSON import/export                    |
| M7        | `chore/launch`            | merged | PWA, Firefox/WebKit e2e, quiet cuts, hide when still, keyless deploy, README, social preview, docs                           |

## Scope of v1.0, checked

| Plan item                                                                                                              | Where                                                          |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Recording: screen/window/tab, camera bubble, mic + screen sound, countdown, pause/resume, chunked storage              | `features/recorder`, `record.spec.ts`                          |
| Studio look: backgrounds (gradient, colour, image, blurred wallpaper), padding, radius, shadow, aspects, camera bubble | `engine/compositor`, `compositor.spec.ts`                      |
| Cursor: smoothed path, size, click highlight, hide when idle                                                           | `cursor-frame.ts`, `resting.test.ts`, `auto-zoom.spec.ts`      |
| Export: MP4, WebM, GIF; resolution and frame-rate presets; progress, cancel                                            | `engine/codec`, `export.spec.ts`                               |
| Projects saved locally, project list, storage usage                                                                    | `features/projects`, `record.spec.ts`                          |
| Auto-zoom, editable zooms with easing                                                                                  | `useAutoZoom.ts`, `auto-zoom.spec.ts`                          |
| Timeline: trim, cut, split, speed, silence and idle detection proposing cuts                                           | `edit.ts`, `quiet.ts`, `timeline.spec.ts`, `quiet-cut.spec.ts` |
| Smart Blur: tracked regions; Hide text behind the browser's flag (stretch)                                             | `useSmartBlur.ts`, `smart-blur.spec.ts`                        |
| Presets (JSON) with a schema and a gallery                                                                             | `features/presets`, `presets.spec.ts`                          |
| Offline PWA, installable, no account                                                                                   | `vite.config.ts`, `UpdatePrompt.vue`, `pwa.spec.ts`            |
| a11y: axe WCAG 2.2 AA in light and dark on every route                                                                 | `a11y.spec.ts` and the feature specs                           |
| Firefox and Safari: feature detection with a clear message                                                             | `capabilities.ts`, `browsers.spec.ts`                          |

Known limits of v1.0, by design (decisions.md): the tracker follows the standard arrow cursor, other shapes stay as
recorded; Hide text needs Chromium's text detector (Experimental Web Platform features); sound from the screen
exists in Chromium only.

## After v1.0, in develop (2026-12-17)

Second pass against the desktop and phone concepts ([concept-review.md](concept-review.md)): microphone meter, audio
ducking while recording, camera ring, Auto-zoom scale/response/cursor follow, zoom curve track, Watermark redact,
preview speed, track zoom, fullscreen stage, Import a video, and the phone studio with bottom tabs and sheets. Tests:
`engine/audio/audio.test.ts`, `auto-zoom-options.test.ts`, `cursor-follow.test.ts`, `concept.spec.ts`,
`phone.spec.ts`. Ducking needs both sources while recording; it cannot be added to a recording afterwards.

## Launch checklist (`reops/standards/open-source.md`)

- [x] README with the hero GIF, badges, comparison, light and dark screenshots; logo and social preview
- [x] `docs/`: architecture, ADRs 0001-0009, configuration, deployment (keyless), privacy, status, testing
- [x] community files and issue forms in `.github/`
- [x] `pnpm audit --prod` clean; `gitleaks detect` over the whole history clean (2026-12-15)
- [x] release binaries with checksums (`release.yml`: zipped `dist/` + `SHA256SUMS.txt`), proven with `v1.0.0-rc.1`
      (pre-release published 2026-12-16, checksum verified)
- [ ] `v1.0.0` released, the live demo deployed from `main` (waits for the owner's word, then automatic)
- [ ] owner settings at the launch ([repository.md](repository.md)): labels, social preview, About, Discussions,
      Immutable releases, Private vulnerability reporting, CodeQL, visibility Public, profile README
