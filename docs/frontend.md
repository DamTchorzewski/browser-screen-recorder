# Front end

The design brief is [DESIGN.md](../DESIGN.md) at the repository root: the "Studio Ember" palette, Geist and Geist Mono,
the three-column studio and what to take from the owner's concept. This file records how the code carries it out.

## Tokens

All colours are CSS custom properties in [main.css](../src/styles/main.css), written in OKLCH with the hex value they
come from in a comment, for a light (`:root`) and a dark (`.dark`) theme. Tailwind 4 reads them through `@theme`.
[tokens.test.ts](../src/styles/tokens.test.ts) parses the file and checks every text pair at 4.5:1 and every UI pair at
3:1 (WCAG 2.2 AA) in both themes.

| Token                    | Light     | Dark      | Use                                                 |
| ------------------------ | --------- | --------- | --------------------------------------------------- |
| `--background`           | `#F7F6F9` | `#0D0C11` | the page behind the panels                          |
| `--card`                 | `#FFFFFF` | `#15141B` | panels: top bar, library, inspector, timeline       |
| `--hover`                | `#E8E5EE` | `#26232F` | hover and highlighted menu items                    |
| `--primary`              | `#C9304F` | `#FF5E7A` | the one main action, active controls, slider fill   |
| `--accent`               | `#6D3FE0` | `#9B6BFF` | selection, keyframes, auto-zoom                     |
| `--link`                 | primary   | primary   | text links                                          |
| `--record`               | `#C41C2F` | `#FF3B4E` | recording state only                                |
| `--success`, `--warning` | green     | amber     | ready and saved; low storage, unsupported codec     |
| `--stage`                | tinted    | tinted    | the frame around the preview, with `--stage-shadow` |
| `--track-audio`          | darker    | `#5EC8FF` | the waveform on the timeline                        |

The signature gradient (`#FF7A59 → #FF5E7A → #9B6BFF`) is the `.bg-ember` utility. It is reserved for the logo, the
Export button and the record ring, and always carries ink text (`#16131D`), which passes 4.5:1 on every stop.

## Type

**Geist** for the interface and **Geist Mono** for timecodes, sizes and values (`.font-timecode`, tabular figures). Both
are variable fonts, self-hosted through Fontsource; nothing loads from a third-party host.

## Layout

- A floating top bar (`.panel`): logo, Projects and Presets, the Record pill in the middle, page actions on the right
  (the editor teleports its status and Export button into `#topbar-actions`), the privacy note and the theme switch.
- The editor is three columns from `xl` up: library (recordings, backdrops, Smart Blur, presets) / stage and
  timeline / inspector. Below
  `xl` the library folds away; below `lg` everything stacks.
- Radius: 8 px controls, 14 px panels, 20 px stage frame. The stage has an inner ring and a large soft shadow; panels
  only a border.

## Rules

- One primary action per screen; secondary actions are outline or ghost buttons. Export is the only ember button.
- Focus is a 2 px ring in `--ring`, offset from the control.
- Nothing animates during recording; every transition is off under `prefers-reduced-motion`.
- No gradient text, no glass, no neon glow (see "What not to copy" in DESIGN.md).
- The editor works from the keyboard: Space plays, S splits at the playhead, Z adds a zoom, B adds a blur region
  (arrow keys move its box on the stage, and resize it from the corner handle), Delete removes the
  selection, Ctrl+Z and Ctrl+Shift+Z undo and redo, Escape clears the selection; trim handles move with the arrow
  keys (Shift for a second). Every target, trim handles included, is at least 24 px (WCAG 2.5.8).
