# Find quiet parts from screen motion and sound loudness

Status: accepted
Date: 2026-12-15

## Context

The plan's mini timeline editor promises "silence and idle detection that proposes the cuts": a screen recording
is full of dead time (a page loading, the presenter thinking, a pause before the next click). Nothing about the
recording is known but its pixels and its sound; the cursor track of Auto-zoom exists only after it ran and does
not see typing or scrolling.

## Decision

- **Two measures, one per 0.2 s** (`engine/analysis/quiet.ts`, decoded in the analysis worker by
  `analyseActivity`): the share of pixels whose brightness changed by more than 12 levels between two frames of the
  screen shrunk to 320 px wide, and the RMS loudness of the recording's sound.
- **Quiet** is a run of samples where less than 0.2 % of the screen changed (a blinking caret is about 0.05 %) and,
  when there is sound, the loudness is under 0.01 (about -40 dBFS). Runs shorter than 2 s are pacing and are kept;
  0.3 s stays at each edge of a cut so speech and motion never start abruptly (not at the very start and end).
- **Proposed as cuts, applied in one undo step**: `withQuietCut` removes the spans from the kept segments, keeping
  each segment's speed. The cuts stay hatched on the timeline, so each can be trimmed back, and one Undo restores
  all of them. The status line says how many parts and how many seconds were cut.

## Consequences

- Works on any recording, with or without a cursor or sound; the same worker decodes the video once more (about
  as fast as Auto-zoom's pass at a smaller size).
- A screen with constant small motion (a video playing, an animated background) has no quiet part: correct, since
  the viewer would see that motion too.
- The thresholds are constants with unit tests; the e2e test records a canvas desktop with a four-second pause.

## Alternatives considered

- **Speed quiet parts up instead of cutting them**: keeps continuity but still wastes time; the speed control does
  this by hand on any segment.
- **Voice activity detection with a model**: more precise for speech, but a download and a dependency for a
  feature that only needs "is anything heard".
- **A list of proposals to accept one by one**: more clicks for the common case; the hatched cuts and Undo give
  the same control after the fact.
