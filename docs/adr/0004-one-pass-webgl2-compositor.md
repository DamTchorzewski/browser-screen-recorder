# Draw each frame in one WebGL2 fragment pass, with the style in resolution-independent points

Status: accepted
Date: 2026-12-14

## Context

The studio look (background, padding, rounded window, shadow, camera bubble) must render at 60 fps in the editor
preview and frame by frame in the export, and the two must match pixel for pixel. A 2D canvas cannot blur or round
a 4K video frame fast enough, and a scene graph (Konva, Pixi) adds a dependency and a second idea of layout. The
same look must also hold on a 1080p preview, a 4K export and a 9:16 Short.

## Decision

- `engine/compositor/` holds a `Compositor` class over a WebGL2 context on an `HTMLCanvasElement` or an
  `OffscreenCanvas`. One full-frame triangle and **one fragment shader** draw everything: every shape is a signed
  distance field in output pixels (anti-aliased at any size), the shadow is a falloff of the window's SDF, the
  blurred background samples a coarse mip level of the recording.
- The layout is a pure function, `computeLayout(style, sourceSize, outputSize, cameraSize)`, unit-tested without a
  GPU. The renderer only turns its rectangles into uniforms.
- The style (`ProjectStyle`, a Zod schema) stores lengths in **points**: 1 pt = 1/1080 of the output's shorter
  side. The inspector shows them as pixels at 1080p; every output size scales them.
- The preview draws on `requestVideoFrameCallback` while playing and once per animation frame after an edit;
  hidden `<video>` elements decode. The export (M3) feeds decoded `VideoFrame`s to the same class.

## Consequences

- Preview and export share one code path; a style looks the same at every resolution and aspect.
- One draw call per frame: on an RTX 5070 Ti the preview at 1856 × 1044 renders every decoded frame (render rate =
  decode rate, 1 dropped frame in 4 s). A mid-range laptop is still to be measured (M7).
- Effects that need several passes (a true Gaussian blur, motion blur on zoom) will need render targets later; the
  one-pass rule is a default, not a law.
- The GPU is required: without WebGL2 the editor shows a message (all target browsers have it).

## Alternatives considered

- **Canvas 2D** (`filter: blur`, `roundRect` clip): simple, but CPU-bound at 1080p and slower still at 4K.
- **Konva / Pixi**: a scene graph we do not need for one fixed composition; Konva stays for the editor overlays.
- **WebGPU**: the future path, but not yet in every target browser; the shader logic ports when it is.
- **Lengths in output pixels**: a style made for 1080p would look half as big in a 4K export.
