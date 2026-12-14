# Keep the cursor in the capture and track it from the frames

Status: accepted
Date: 2026-12-14

## Context

The studio look (smooth cursor, click highlights, auto-zoom) needs the cursor path and the clicks. Screen Studio reads
them from macOS. A web page cannot read the pointer over other applications: `getDisplayMedia` gives pixels only,
and pointer events reach the page only while the pointer is over it.

## Decision

- The capture keeps the cursor in the video (`cursor: "always"` in the `getDisplayMedia` constraints).
- A **cursor tracker** in a Web Worker finds it in each frame (frame difference, template matching against the
  common OS cursors, refined between frames), producing the path and the clicks (a stop plus a click-like change).
  Its accuracy is measured on a fixture set of recordings in CI (M5, target ≥ 90 %).
- The user can always correct the path and add manual zoom keyframes; the tracker only proposes.
- An optional browser extension that records exact pointer events in a tab is a `1.x` idea, not `v1.0`.

## Consequences

- Works for any surface (screen, window, tab) on every OS without an install.
- The original cursor stays in the pixels: the "smoothed cursor" draws over it, and hiding the original needs
  inpainting of a small patch around it (done by the compositor from the neighbouring frames).
- Accuracy depends on the cursor theme; unusual cursors fall back to the manual keyframes.

## Alternatives considered

- **A desktop wrapper (Electron) reading the OS pointer**: exact, but an install per platform (ADR 0001).
- **Pointer events only**: exact but limited to recording FrameCraft's own tab, which is not the use case.
- **`cursor: "never"` and no tracking**: no smooth cursor, no auto-zoom: loses the killer feature.
