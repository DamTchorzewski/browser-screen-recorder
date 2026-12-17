# Concept review, second pass (2026-12-17)

The studio after PR #15 compared with the two concept images (desktop studio, three phone screens). The concepts are
the target for layout and features; their fake version text, people and garbled code are not copied (DESIGN.md, "What not
to copy"). Each row says what changes in this pass, or why it does not.

## Desktop

| Concept                                                                                      | App after #15                              | This pass                                                                                                      |
| -------------------------------------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Top bar: record button and a live microphone level meter beside it                           | Record link only, no meter                 | Meter in the top bar while a microphone is live (mic check on the Record page, countdown, recording, pause)    |
| Top bar: "Studio Active" state pill                                                          | "Ready" / "Interrupted" pill in the studio | Kept: a real state, as DESIGN.md asks                                                                          |
| Top bar: "v1.0.0", avatar                                                                    | none                                       | Left out: no accounts (local-first), version stays in the README                                               |
| Left column "Media & Overlays": Recordings, Canvas Backdrops, Effects, Smart Blur, Presets   | Recordings, Backdrops, Smart Blur, Presets | Effects tile left out: the concept's effect curves have no matching feature; zoom curves live on the timeline  |
| Stage: camera bubble with a coral → violet ring                                              | bubble with a hairline edge                | Built: **Camera ring** (style `camera.ring`), drawn by the compositor in preview and export                    |
| Stage: Smart Redact card on the picture                                                      | blur boxes placed on the stage             | Kept as is: the redact boxes are the working form of the card                                                  |
| Right column "Creative Canvas Controls": aspect, padding, radius, shadow, backdrop swatches  | Frame, Background, Window, Cursor, Camera  | Kept, plus the **Auto-zoom card** and the Redact and Sound rows below                                          |
| Auto-Zoom Engine card: switch, Scale, Response                                               | an Auto-zoom button on the timeline only   | Built: switch adds or removes the found zooms, Scale sets their level, Response the ease time                  |
| Rows: Cursor Follow, Audio Ducking, Watermark Redact                                         | none                                       | Built: **Cursor follow** (zoom follows the cursor), **Audio ducking** (recording), **Watermark redact**        |
| Timeline: transport with a speed chip (1.2x)                                                 | back / play / forward                      | Built: preview speed chip (1x, 1.2x, 1.5x, 2x); export speed stays the segments' own                           |
| Timeline: zoom slider for the tracks                                                         | none, the whole recording always fits      | Built: track zoom with − / slider / +, the tracks scroll sideways                                              |
| Tracks: Video (filmstrip), Audio (waveform), Auto-Zoom (curve with diamond keys), Smart Blur | Video, Zoom blocks, Blur, Audio waveform   | Built: tracks in the concept's order; the zoom lane draws the **zoom curve** with diamond keys over the blocks |
| Fullscreen button                                                                            | none                                       | Built: stage fullscreen                                                                                        |

## Phone

| Concept                                                                                                          | App after #15                                    | This pass                                                                                       |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Own studio screen: brand, state, Export in the header                                                            | desktop columns stacked                          | Built: phone studio with its own header (back, name, state, Export)                             |
| Stage edge to edge, scrub bar, play, back/forward, speed chip, time                                              | stacked desktop panels                           | Built                                                                                           |
| Timeline with labelled tracks: Video, Audio, Auto-Zoom, Smart Blur                                               | desktop timeline, squeezed                       | Built: compact tracks with the zoom curve; tap a block to select it                             |
| Bottom tab bar: Canvas, Zoom, Blur, Audio, Presets                                                               | none                                             | Built: each tab opens its bottom sheet                                                          |
| Sheet "Creative Canvas Controls": aspect, padding, radius, shadow, backdrop flow with +                          | inspector stacked under the stage                | Built                                                                                           |
| Sheet "Auto-Zoom & Smart Redact": engine switch, Scale, Response, Cursor follow, Audio ducking, Watermark redact | none                                             | Built                                                                                           |
| Recording on a phone                                                                                             | the Record page says the browser lacks a feature | Phone browsers cannot capture the screen: the Record page says so and offers **Import a video** |
| Editing and export of recordings made elsewhere                                                                  | only projects recorded in this browser           | Built: **Import a video** (MP4, WebM, MOV) on Projects and Record, on phone and desktop         |

## Gap features (`03-concept-gaps.md`)

- Microphone level meter: top bar, built.
- Audio waveform track and auto-zoom curve track: built (the waveform existed; the curve is new).
- Audio ducking: built at recording time. Screen sound and microphone are mixed into one track while recording, so the
  screen sound is lowered while you speak, in the audio thread; the studio shows whether a recording was ducked.
  Ducking an already recorded project is not possible: its two sources are one track by then.
- Watermark redact: built, a blur box over the whole video in a corner, moved like any blur box.
- Camera bubble with a ring: built.
