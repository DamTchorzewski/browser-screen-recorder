# FrameCraft design

The visual direction of FrameCraft, written on 2026-12-15 from the owner's concept (`.scratch/design/concept.jpg`, local
only). The concept is the target: a dark, focused studio where the user's recording is the brightest thing on screen,
framed by quiet panels, with a warm coral-to-violet signature. Bring every screen (home, recorder, editor, export,
presets, settings) to this level.

## What to take from the concept

- **Three-column studio**: left library (Recordings, Backdrops, Effects, Smart Blur, Presets as collapsible sections
  with thumbnails), centre stage with the styled preview, right inspector ("Canvas controls": aspect segmented control,
  sliders with live values, backdrop swatches, Auto-zoom card with a switch).
- **Top bar**: product mark, state pill ("Recording", "Ready"), a record button with a source dropdown, a live microphone
  level meter, and one gradient primary action (Export).
- **Timeline** under the stage: transport controls, speed chip, zoom slider, tracks for video (thumbnails), audio
  (waveform), auto-zoom (keyframe curve with diamond handles) and smart blur (regions); the playhead is a thin bright line.
- **Smart Redact card** and the camera bubble as floating, glassy overlays on the stage.

## How the studio looks now (2026-12-17)

- The left column is titled "Media and overlays"; Recordings, Backdrops, Smart Blur and Presets each sit in their own
  bordered tile, as in the concept.
- The right column is titled "Look of the video" above Frame, Background, Window, Cursor and Camera, then "Auto-zoom and
  redact": the Auto-zoom engine card (switch, Scale, Response) and the Cursor follow, Audio ducking and Watermark
  redact rows.
- The top bar shows the live microphone meter beside Record while a microphone is open.
- The timeline: transport with the preview speed chip, track zoom and fullscreen; tracks Video, Audio, Auto-zoom (the
  zoom curve with diamond keys over the zoom blocks) and Smart Blur.
- On a phone (narrower than 768 px) the studio is its own screen from the phone concept, not the columns stacked: a
  header with the name, state and Export; the stage; the transport; the tracks; and a bottom tab bar (Canvas, Zoom,
  Blur, Audio, Presets) whose tabs open bottom sheets. The app bar steps aside there.
- The differences to both concepts, and what was left out, are in [docs/concept-review.md](docs/concept-review.md).

## What not to copy

- A real person's photo as the camera bubble in demos and screenshots: use an illustrated or generated placeholder.
- Garbled code in the preview: demo recordings show a real sample (this repository's own code or the demo page).
- Version text like "v1.0.0" in the bar before it is true; "Studio Active" becomes a real state.
- Gradient on every control: gradient only on Export, the record ring and the selected keyframe; the rest is neutral.

## Palette: "Studio Ember"

Unique to FrameCraft: warm graphite with a coral → violet signature (the old amber `--primary` is replaced). Tokens as
CSS custom properties in OKLCH (convert and check contrast: text ≥ 4.5:1, UI ≥ 3:1, both themes).

| Token              | Dark                          | Light     | Use                              |
| ------------------ | ----------------------------- | --------- | -------------------------------- |
| `--bg`             | `#0D0C11`                     | `#F7F6F9` | app background                   |
| `--surface`        | `#15141B`                     | `#FFFFFF` | panels                           |
| `--surface-raised` | `#1D1B25`                     | `#F0EEF4` | cards, popovers                  |
| `--border`         | `#2A2734`                     | `#E1DDE8` | hairlines                        |
| `--text`           | `#EEEAF4`                     | `#16131D` | body                             |
| `--text-muted`     | `#A39DB2`                     | `#5C5669` | labels                           |
| `--primary`        | `#FF5E7A`                     | `#D93A5A` | primary, focus ring              |
| `--accent`         | `#9B6BFF`                     | `#6D3FE0` | selection, keyframes, auto-zoom  |
| `--signature`      | `#FF7A59 → #FF5E7A → #9B6BFF` | same      | Export button, record ring, logo |
| `--record`         | `#FF3B4E`                     | `#D91F33` | recording state only             |
| `--success`        | `#3DD68C`                     | `#0F7A4A` | ready, saved                     |
| `--warning`        | `#FFB547`                     | `#A65F00` | low storage, unsupported codec   |

Timeline track colours: video `--primary` 60 %, audio `#5EC8FF`, auto-zoom `--accent`, blur `#C9C3D6`.
Backdrop presets ship as a curated gallery of gradients and mesh gradients made from the signature hues.

## Type, space, shape

- **Geist** (UI) and **Geist Mono** (timecodes, values), self-hosted; timecodes in tabular figures.
- Scale 12 / 13 / 14 / 16 / 20 / 28; 4 px grid; radius 8 (controls) / 14 (panels) / 20 (stage frame); the stage frame has
  a subtle inner border and a large soft shadow, panels do not.
- Motion with **motion-v** (Motion for Vue): panel and popover springs, 120–220 ms, keyframe drag with inertia; nothing
  animates during recording; `prefers-reduced-motion` respected.

## Libraries

Vue 3 + **shadcn-vue** (reka-ui primitives) + **Tailwind CSS 4** with these tokens; **Lucide** icons (`@lucide/vue`);
**motion-v** for motion; **vue-konva** for stage overlays (blur boxes, camera bubble handles, crop); the timeline as an own
component on Canvas 2D (thumbnails, waveform via Web Audio peaks) with DOM handles for a11y; **VueUse** for pointer,
resize and keyboard shortcuts; command palette (`⌘K`) and full keyboard control of the timeline.

## Screens to bring to this level

Home (projects grid with hover previews), Recorder (source picker, countdown, live meters), Editor (concept), Export
(presets, progress with frame preview), Presets gallery, Settings; empty and permission-denied states; light theme of
equal quality.
