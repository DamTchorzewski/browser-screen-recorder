# The cut as segments of source time, with snapshot undo

Status: accepted
Date: 2026-12-15

## Context

M4 adds trimming, cutting, splitting, speed changes and zooms. The preview and the export have to agree to the
frame, edits have to be undoable, and the model has to stay simple enough to test without a browser.

## Decision

- An `Edit` (`engine/timeline/edit.ts`, Zod schema, stored on the project) is an ordered list of **kept segments**
  of the recording, each `{ start, end, speed }` in seconds of the source, and an ordered list of **zooms**
  `{ start, end, scale, x, y }`. Everything not in a segment is cut. There are no tracks or clips to place:
  a screen recording is one continuous source.
- Output time follows from the segments (`outputDuration`, `sourceToOutput`, `outputToSource`). The export maps
  every output frame to a source time; the preview plays the source video and jumps over cuts and sets
  `playbackRate` per segment (`usePlayback.follow`, on every frame).
- Every operation is a pure function that returns a new `Edit`. **Undo is a stack of snapshots** (100 steps);
  the steps of one drag share a group and undo together. No command objects, no diffing.
- A zoom eases in and out over 0.6 s (`easeInOutCubic`); two zooms that touch move straight from one target to
  the next. The compositor gets the zoom as a **view rectangle** of the output frame and samples the scene through
  it in the same shader pass; the camera bubble is drawn unzoomed, where the viewer expects it.
- Sound in a segment at another speed is **resampled** (linear interpolation, the pitch follows the speed, like a
  tape). The preview turns off `preservesPitch` so it sounds the same as the export.
- The timeline shows source time: cut parts stay on the filmstrip, hatched, so a trim can bring them back.

## Consequences

- The model is 15 unit tests of plain functions; the e2e test splits, cuts, speeds up, zooms, undoes and redoes,
  then checks the exported file's duration.
- Pitch-preserving time stretch (for speech at 1.5×) is not in `v1.0`; it would need a WSOLA or phase-vocoder
  pass in the export worker.
- Undo history lives in memory: it is gone after a reload (the edit itself is saved).

## Alternatives considered

- **Output-time timeline** (segments laid end to end): closer to a video editor, but a cut part disappears and
  can only come back by undo.
- **Command pattern undo**: smaller history, more code and more ways to get out of step.
- **Zoom as a separate render pass**: a second render target for no visible gain.
