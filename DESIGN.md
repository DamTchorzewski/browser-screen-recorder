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

## How the studio looks now (2026-12-17, third concept pass)

- Top bar: the logo with FrameCraft and the real version, a real state pill (Studio active, Interrupted, Recording live);
  in the middle the record button with a chevron menu (record, import) and the always-shown microphone meter; on the
  right the project ⋮ menu, "Export Studio Cut" and a round app menu (pages, privacy, theme).
- The left panel "Media & Overlays" and the right panel "Creative Canvas Controls" close with their X. Library cards:
  icon, title, ⋮ menu, a large preview tile and a small grid. The right panel follows the concept's order; the rest of
  the settings live under "Advanced" or inside the Cursor Follow row.
- The stage sits in a dark rounded frame; a Smart Redact card lists the regions hidden at the playhead.
- The timeline header holds the edit tools as icons, the centred transport with a plain play icon and the speed chip,
  and the track zoom with fullscreen. Track labels: Video Track, Audio Track, Auto-Zoom, Smart Blur, the selected
  track with a violet accent bar. Diamonds mark where kept parts of the clip meet.
- Sliders and the auto-zoom toggles are violet; the phone's first canvas slider stays ember, as in its concept.
- Help text sits behind small "i" buttons (toggletips) instead of lines under the controls.
- On a phone (narrower than 768 px) the studio is its own screen: a header with the logo, the state, Export and the
  project menu; the stage edge to edge; a scrubber above the transport; the tracks; and a bottom tab bar (Canvas, Zoom,
  Blur, Audio, Presets) whose tabs open bottom sheets. Undo, redo and split are in the timeline's ⋮ menu.
- The differences to both concepts, and what was left out, are in [docs/concept-review.md](docs/concept-review.md).

## What not to copy

- A real person's photo as the camera bubble in demos and screenshots: use an illustrated or generated placeholder.
- Garbled code in the preview: demo recordings show a real sample (this repository's own code or the demo page).
- Version text that is not the real one: the bar reads it from `package.json`; "Studio Active" is a real state.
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
