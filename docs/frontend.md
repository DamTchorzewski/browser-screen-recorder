# Front end

The visual system of FrameCraft: tokens, type, the one motif, and the rules that keep the UI quiet around the
video. Tokens live in `src/styles/main.css`; their contrast is tested in `src/styles/tokens.test.ts`.

## Direction

An editing bench. The **light theme** is the cutting mat: cool grey with a faint 24 px grid and a major line every
120 px, ink-blue text. The **dark theme** is the darkroom: Prussian night with a sodium **safelight** amber. The
video is the subject; the chrome stays flat and low-contrast around it.

| Token                | Light     | Dark      | Use                                                  |
| -------------------- | --------- | --------- | ---------------------------------------------------- |
| `--background`       | `#e6ebef` | `#0e1726` | the mat                                              |
| `--card`             | `#f6f8fa` | `#152238` | the rail, lists, panels                              |
| `--foreground`       | `#17202b` | `#e8edf3` | text                                                 |
| `--muted-foreground` | `#4a5868` | `#9fadc0` | secondary text                                       |
| `--primary`          | `#e3a21a` | `#f2b33d` | the safelight: the main action of a screen           |
| `--accent-text`      | `#7a4e00` | `#f2b33d` | amber used as text (links)                           |
| `--record`           | `#c8102e` | `#ff5a6e` | recording only (the live indicator, the stop button) |
| `--crop`             | `#17202b` | `#f2b33d` | crop marks                                           |

Red never means anything but "recording"; errors use `--destructive`.

## Type

One family, **Archivo** (variable, weight and width axes, self-hosted through Fontsource). The width axis does the
work a second family would: headings are expanded (`font-stretch: 118–125%`, like the edge print of film stock),
body text is normal width, timecodes and sizes are condensed with tabular figures (`.font-timecode`). Sentence
case everywhere; no all-caps labels.

## The motif: crop marks

`StageFrame` draws a framed area on the mat with crop marks at its corners. It frames the recording area, empty
states and the preview, and nothing else, so it keeps its meaning: "this is the picture".

## Rules

- One primary (amber) action per screen. Secondary actions are outline or ghost buttons.
- Motion only answers an action (a panel opens, a segment snaps) and runs only with
  `prefers-reduced-motion: no-preference`.
- Focus is a 2 px ring in `--ring` (ink in light, amber in dark), offset from the control.
- Targets are at least 24 × 24 px; the rail links are 40 px tall (44 px on a phone).
