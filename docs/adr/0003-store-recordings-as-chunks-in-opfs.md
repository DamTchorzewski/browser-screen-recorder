# Store each recording as one-second chunk files in OPFS

Status: accepted
Date: 2026-12-14

## Context

A screen recording can be gigabytes. Holding it in memory until the user stops risks losing everything on a crash,
a closed tab or a full disk, and IndexedDB is slow for large binary writes. The Origin Private File System (OPFS)
gives the page private files with streaming writes, and `FileSystemWritableFileStream` writes to a swap file that is
only committed on `close()`.

## Decision

- `MediaRecorder` runs with a 1 s timeslice. Each chunk it hands over is written **as its own file**
  (`projects/<id>/<track>/000001.chunk`) and closed at once, so a crash loses at most the chunk in flight.
- A track is read back as `new Blob(files)`: the chunks of one recorder concatenate into one valid WebM (or fragmented
  MP4) stream, and the Blob is lazy, so nothing is copied.
- The screen and the camera are separate tracks (the camera is a bubble the compositor positions); the system audio
  and the microphone are mixed into the screen track with Web Audio.
- Metadata (name, status, duration, tracks, size, thumbnail) is in IndexedDB through Dexie. The duration is measured
  while recording, because a `MediaRecorder` WebM carries none. A project left as `recording` after a reload becomes
  `interrupted` and plays up to its last chunk.

## Consequences

- Crash safety without a finalising step; the project list can show partial recordings.
- Seeking in a raw WebM without cues is slower; the export (M3) remuxes with Mediabunny anyway.
- Every chunk is a small file: thousands for an hour; the OPFS handles this well in Chromium.

## Alternatives considered

- **One file written with `createWritable` through the whole recording**: nothing is committed until `close()`, so a
  crash loses all of it.
- **`createSyncAccessHandle` in a worker**: appends in place, but needs a worker round trip per chunk and is not
  needed for 1 s chunks.
- **IndexedDB blobs**: works, but slower for large data and counted the same against the quota.
