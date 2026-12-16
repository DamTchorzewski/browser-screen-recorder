# Changelog

All notable changes to FrameCraft. Generated from the commits by [git-cliff](https://git-cliff.org); versions
follow [SemVer](https://semver.org).

## [1.0.0] - 2026-12-15

### Features

- **ui:** Add design tokens, app shell and first pages
- **recorder:** Record screen, camera and microphone into OPFS chunks
- **compositor:** Draw the studio look in one WebGL2 pass
- **editor:** Preview the styled recording and edit its look in an inspector
- **export:** Render, encode and mux a project frame by frame
- **export:** Export from the editor with progress and cancel
- **design:** New palette tokens, Geist type and a floating top bar
- **editor:** Three-column studio with a library and a timeline
- **design:** Project grid and recorder panels in the new look
- **timeline:** Model the cut as segments, speeds and zooms
- **export:** Export the cut with its speeds and zooms
- **editor:** Edit the cut on the timeline with undo and redo
- **analysis:** Track the cursor and its clicks in screen frames
- **compositor:** Draw a smooth cursor and click rings
- **editor:** Add Auto-zoom to the timeline
- **compositor:** Draw blur and pixelate regions from the edit
- **analysis:** Follow a blur region through the recording
- **editor:** Add Smart Blur to the timeline and the stage
- **presets:** Add the preset gallery with JSON import and export
- **pwa:** Install FrameCraft and use it offline
- **editor:** Cut quiet parts of a recording in one step
- **cursor:** Hide the drawn cursor while it rests
- **compat:** Say plainly what Firefox and Safari can do

### Fixes

- **theme:** Switch colours without transitions
- **analysis:** Find clicks when the cursor leaves or hides at once

### Documentation

- Add community files, ADR 0001, project docs and README skeleton
- **status:** Mark M0 merged and M1 in review
- Describe the compositor and mark M2 in review
- Add ADR 0005 on the export pipeline and mark M3 in review
- Add the design brief from the owner's editor concept
- Describe the Studio Ember front end and mark M3 merged
- Add ADR 0006 on the edit model and mark M4 in review
- Add ADR 0007 on the cursor tracker and mark M5 in review
- Add ADR 0008 on Smart Blur and presets and mark M6 in review
- Launch README, social preview and the v1.0 status
- Order the README sections as in the reference READMEs
- Tick the GitHub settings applied on 2026-12-15

