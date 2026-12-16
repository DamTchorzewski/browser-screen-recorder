# Find the cursor by masked template matching, measured on synthetic fixtures

Status: accepted
Date: 2026-12-15

## Context

ADR 0002 keeps the cursor in the capture and tracks it from the frames. M5 had to choose how, and how to prove
the ≥ 90 % accuracy target without a corpus of real recordings in the repository (they would carry private
screens, and large binaries do not belong in git).

## Decision

- **Tracker** (`src/engine/analysis/tracker.ts`): frames are decoded at 720 p (half of a taller recording) and
  10 fps in a worker. The standard arrow is rasterised at 22 sizes; a **masked normalised cross-correlation** over
  its fill and edge (both polarities: white and black cursors) finds candidates, a quick every-third-pixel pass
  rejects most places, and a **side check** keeps only shapes whose every side is an edge against the fill (a
  panel corner correlates with the straight side but has no diagonals).
- A cursor is only **picked up where something moved**; after five sightings its size is locked to ±2 steps, a
  still cursor is kept where it was, and inside a big moving area (scrolling, video) only a match about as good
  as before is believed.
- **Clicks** are a still cursor plus a change of at least 3 % of the pixels around it; the track stores positions
  as fractions of the frame (`Project.cursor`).
- **Auto-zoom** groups clicks within 3 s and 30 % of the frame into one zoom (1 s before, 1.5 s after, closer for
  a tighter group). Suggestions become ordinary zooms in one undo step and never cover the user's own.
- The **drawn cursor** is the same arrow, smoothed forwards and backwards (no lag) and drawn by the compositor;
  the recorded one is painted over with a patch blended from the edges of a small box around where it is.
- **Accuracy is measured on synthetic fixtures** (`src/engine/analysis/testing/synthetic.ts`): seeded desktops
  with windows, text, scrolling, playing video and a spinner, at 100–200 % scale, light and dark, Windows and
  macOS arrows, with noise. The unit test requires a mean of ≥ 90 % within 4 px, ≥ 80 % on each fixture, ≤ 0.2
  % ghost detections and ≥ 80 % click recall and precision. An e2e test records a canvas with a real arrow through
  the whole path (MediaRecorder, VP9, decode, track, suggest).

## Consequences

- No model download, no install, deterministic results; 10–25 ms a frame on a laptop, so a minute of recording
  is analysed in about 10 s, once (the track is saved).
- Only the standard arrow is tracked. The hand, the I-beam and custom themes are not; the user adds zooms by hand
  (Add zoom), which was always the fallback.
- The fixtures prove the algorithm on what they model, not on every real desktop. Real recordings (with the
  owner's consent, small and redacted) are a follow-up to add to the set.
- The painted-over patch is invisible on flat UI and a soft smudge on busy text; with the smooth cursor off the
  recording is left untouched.

## Alternatives considered

- **A neural detector** (ONNX in the browser): more cursor types, but a model to train, ship and license, and
  slower on weak machines.
- **Frame differencing alone**: finds motion, not the cursor; fails while scrolling or with video on screen.
- **Unmasked template matching**: matches the background around the arrow and fails on every theme change.
