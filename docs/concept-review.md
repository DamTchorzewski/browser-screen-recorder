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

# Concept review, third pass (2026-12-17)

The owner asked for every screen to match its concept closely. This pass changes the layout and the look; no feature was
removed. Extra settings and help text moved into menus, collapsibles and info buttons. Screenshots of every screen were
compared side by side with both concepts (`.scratch/readme-shots`, made by `scripts/readme-shots.mjs`).

## Desktop

| Concept                                                                                          | After this pass                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Logo, "FrameCraft", "v1.0.0" under it, green "Studio Active"                                     | Built. The version is the real one from `package.json`; the pill shows the real state: Studio active, Interrupted or Recording live                                                                                                 |
| Record button with a chevron, microphone meter with bars                                         | Built. The chevron offers Record the screen and Import a video. The meter is always shown; its mic button runs a level check                                                                                                        |
| Gradient "Export Studio Cut" on the right, avatar                                                | Built. In place of the avatar, a round menu: Projects, Presets, the privacy page and the theme (there are no accounts)                                                                                                              |
| No project row above the stage                                                                   | The name, size and sound facts, Rename and Delete moved into a project ⋮ menu beside Export                                                                                                                                         |
| Stage in a dark rounded frame; Smart Redact card with "BLURRED • AUTO-REDACT"                    | Built. The card lists the regions at the playhead; its chip says Blurred or Pixelated, and Auto-redact, Watermark or Manual                                                                                                         |
| "Media & Overlays" with an X; cards with ⋮, a large tile and a small grid                        | Built: Recordings, Canvas Backdrops, Smart Blur (blurred preview, region grid, help in an info button), Presets (+ tile, grid)                                                                                                      |
| Effects card                                                                                     | Left out, as in pass 2: no feature behind it                                                                                                                                                                                        |
| Timeline header: icon, title, centred transport, plain play, speed chip, zoom slider, fullscreen | Built. Undo, Redo, Split, Add zoom, Auto-zoom, Cut quiet parts and Add blur are a compact icon group by the title                                                                                                                   |
| Status line under the toolbar                                                                    | Tool results show for a few seconds as a note over the tracks; selection controls appear only while something is selected                                                                                                           |
| Track labels Video Track (accent bar), Audio Track, Auto-Zoom, Smart Blur                        | Built. The accent bar marks the track of the selection, the video track by default                                                                                                                                                  |
| Diamonds at cuts on the video clip; purple auto-zoom curve                                       | Built: a diamond wherever two kept parts of the clip meet                                                                                                                                                                           |
| "Creative Canvas Controls" with an X, in the concept's order                                     | Built: text-only ratios (Source last), Canvas Padding (96px), Smooth Corner Radius, Drop Shadow Ambient, Backdrop Flow with +, the Auto-Zoom Engine card, then Cursor Follow, Audio Ducking and Watermark Redact rows with chevrons |
| Purple sliders                                                                                   | Built                                                                                                                                                                                                                               |
| —                                                                                                | Background type, colours, angle, shadow strength and the camera settings sit under "Advanced"; the cursor settings inside Cursor Follow                                                                                             |

Both side panels close with their X and come back from the buttons above the stage; the choice is remembered.

## Phone

| Concept                                                                                                              | After this pass                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Logo, "FrameCraft", green "Studio Active", Export                                                                    | Built. The logo goes back to Projects; the project name and actions are in the ⋮ menu |
| Preview edge to edge with the camera bubble                                                                          | Built (the bubble shows when the recording has a camera; imported videos have none)   |
| Scrubber above pause, rewind, fast-forward, "1.2x", "00:15 / 01:00"                                                  | Built                                                                                 |
| Timeline header with a zoom slider, no undo row                                                                      | Built: Undo, Redo and Split are in the timeline's ⋮ menu                              |
| Video Track active with an accent bar; Audio Track, Auto-Zoom, Smart Blur                                            | Built                                                                                 |
| Canvas sheet: "Canvas Padding (48px)", Backdrop Flow ending with +, first slider pink                                | Built                                                                                 |
| Zoom sheet: Smart Redact card on the stage, Cursor Follow and Watermark Redact toggles, Audio Ducking with a chevron | Built; the help lines are info buttons now                                            |

Left out on purpose: the concept's avatar and people, its code, and its "Mobile" and "iOS showcase" captions.
