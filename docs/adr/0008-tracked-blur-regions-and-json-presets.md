# Blur regions tracked by template matching, and presets as versioned JSON

Status: accepted
Date: 2026-12-15

## Context

M6 brings the last two killer features of the plan: **Smart Blur** (blur or pixelate a region that follows the
content, plus a "hide text" mode behind a flag) and **presets** (a look and export settings per platform, shared
as JSON validated by a schema, with a built-in gallery). The blur has to look the same in the preview and the
export, stay undoable like every other edit, and the acceptance asks for proof that it follows a moving box.

## Decision

- **Model.** A blur region is part of the `Edit` (`engine/timeline/blur.ts`): `{ start, end, mode, strength,
keys, tracked }` in source seconds, its box in fractions of the recording. One key is a still box; a tracked
  region has a key every 0.1 s and the box moves in a straight line between keys. Regions may overlap in time;
  the compositor draws up to eight at once. Older edits without regions still load (`parseBlurs`, field by field).
- **Drawing.** The same fragment pass redacts the screen texture inside each box before the frame is composed:
  pixelate reads the mip level of the cell size at the cell centre (the cell's average), blur takes nine taps at a
  coarse mip level. Sizes are fractions of the recording's height, so preview and export match at any size; edges
  are hard, so nothing of the text leaks at the border.
- **Tracking.** The user places the box once; the analysis worker decodes the region's time at 540 p and 10 fps
  and `BoxTracker` (`engine/analysis/box-tracker.ts`) follows it forwards and backwards from that frame:
  normalised cross-correlation of a grey template (sampled on a grid of at most 40 × 40) on box-blurred frames,
  searched around the position predicted from the last motion, coarse then fine, the template adapting slowly
  while the match is strong and the box held in place when the match is lost.
- **Hide text** uses the browser's `TextDetector` (Shape Detection API; Chromium behind a flag). Lines that look
  like an e-mail address, a phone or card number or a prefixed API key (`engine/analysis/sensitive.ts`) become
  regions at the playhead. Without the API the button explains which flag turns it on.
- **Presets** are `framecraft-preset` version 1 files (`features/presets/schema.ts`, Zod, strict): name,
  description, the portable part of the style (an image backdrop is replaced by the blurred recording) and
  optional export settings. The JSON Schema is published at `/schemas/preset-v1.json`, generated from the Zod
  schema (`pnpm presets:schema`) and compared with it in a unit test. Seven built-ins (YouTube, LinkedIn, X,
  Shorts, Instagram, README GIF, Clean) live in code; the user's own presets live in Dexie (`presets`, v3).
  Applying a preset sets the project style and the Export dialog's settings (one shared value).

## Consequences

- Blur regions are ordinary edits: undo, redo, save and export need no special case.
- On the moving-box fixtures (`engine/analysis/testing/moving-box.ts`: sliding, bobbing, scrolling with the page,
  still; light and dark; noise) the tracker is exact to the pixel at 4–6 ms a frame; the e2e test records a
  sliding address through the real path and checks the box stays on it and the text is gone.
- Template matching follows translation, not rotation or a strong change of scale; a region that loses its
  content stays put, and the user moves it and presses Follow again.
- Hide text works only where the browser has the text detector; it is a helper, never the only protection.
- A preset file from a newer FrameCraft is refused with a clear message instead of being half applied.

## Alternatives considered

- **Konva overlays for the blur boxes** (DESIGN.md): DOM boxes over the canvas do the same with native focus and
  keyboard handling, and keep one way of drawing overlays (the zoom aim already uses it).
- **Optical flow or a learned tracker**: more robust to deformation, much more code or a model download.
- **tesseract.js for Hide text**: works everywhere, but a model of several MB and a WASM engine to self-host for a
  stretch feature.
- **Presets as partial styles**: smaller files, but applying one would depend on the project it lands on.
