# Export frame by frame in a worker, streamed to a file in OPFS

Status: accepted
Date: 2026-12-15

## Context

An export must match the preview exactly, run without freezing the editor, keep memory flat for long 4K recordings,
and produce files that play everywhere. Codec support differs between browsers and machines.

## Decision

- `engine/codec/export-job.ts` runs in a dedicated worker (`features/export/export.worker.ts`, plain messages:
  start, cancel, progress, done, error). It demuxes and decodes the recording with **Mediabunny** (WebCodecs),
  draws every output frame with the **same `Compositor`** as the preview on an `OffscreenCanvas`, and encodes it
  with `CanvasSource`.
- Output frames are spaced exactly 1/fps; `samplesAtTimestamps` picks the screen and camera frame for each time and
  decodes each packet once. Every `VideoSample` and `VideoFrame` is closed right after it is drawn.
- MP4 tries H.264, then AV1, then VP9 (AV1 first when the user asks); WebM tries VP9, AV1, VP8. Audio is AAC (or
  Opus) in MP4 and Opus in WebM, pumped alongside the video so the muxer interleaves without buffering. Codec
  support is probed with `getFirstEncodableVideoCodec`; nothing is encodable → a clear message.
- MP4 and WebM are written through `StreamTarget` straight into `exports/export.<ext>` in OPFS (the previous export
  is replaced), so a long export never has to fit in memory; the disk-backed `File` is handed to a download.
- GIF is drawn the same way, read back with a 2D canvas and encoded with **gifenc** (a palette per frame, delays
  rounded so the total stays exact). No ffmpeg.wasm: WebCodecs covers every target browser.

## Consequences

- What you see is what you export (one renderer); the editor stays responsive while exporting.
- The export canvas keeps its drawing buffer (`preserveDrawingBuffer`), because the encoder reads it after an await.
- One export at a time per tab; the last export uses OPFS quota until the next one replaces it.

## Alternatives considered

- **ffmpeg.wasm**: slower, a large download, no hardware encoding; kept as an idea for formats WebCodecs lacks.
- **`MediaRecorder` on the preview canvas**: real time only, no frame accuracy, no control of the codec.
- **`BufferTarget`**: simpler, but a 10-minute 4K export would sit in memory.
