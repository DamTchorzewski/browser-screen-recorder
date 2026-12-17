// The README showcase (see scripts/readme-showcase.mjs): FrameCraft palette "Studio Ember", graphite with coral and violet.
// The shots come from `pnpm readme:shots` (the production build with a drawn demo desktop), into .scratch/readme-shots.
export default {
  name: "FrameCraft",
  tagline: "A screen recording studio in your browser: record, auto-zoom, style and export",
  chips: "Runs in your browser · no upload · open source",
  url: "browser-screen-recorder.damreboot.pl",
  logo: "docs/images/logo.svg",
  palette: {
    bg: "#0b0a0e",
    glow1: "rgba(240,80,110,.22)",
    glow2: "rgba(139,92,246,.22)",
    grid: "rgba(220,200,230,.06)",
    text: "#f2eef5",
    muted: "#a29aab",
    border: "#2a2530",
    chip: "rgba(22,19,26,.8)",
    accent: "#f0506e",
    frame: "#352e3c",
    ring: "rgba(240,80,110,.14)",
    surface: "#141217",
    chrome: "#110f14",
    urlbg: "#1d1a22",
    phoneBar: "#141217",
  },
  boards: [
    {
      name: "hero",
      kind: "hero",
      desktop: ".scratch/readme-shots/desk-editor.png",
      phone: ".scratch/readme-shots/mob-studio.png",
    },
    {
      name: "record",
      kind: "feature",
      title: "Record",
      desktop: ".scratch/readme-shots/desk-record.png",
    },
    {
      name: "export",
      kind: "feature",
      title: "Export",
      desktop: ".scratch/readme-shots/desk-export.png",
    },
    {
      name: "presets",
      kind: "feature",
      title: "Presets",
      desktop: ".scratch/readme-shots/desk-presets.png",
    },
    {
      name: "projects",
      kind: "feature",
      title: "Projects",
      desktop: ".scratch/readme-shots/desk-projects.png",
    },
    {
      name: "phones",
      kind: "phones",
      phones: [
        { file: ".scratch/readme-shots/mob-studio.png", label: "Studio" },
        { file: ".scratch/readme-shots/mob-canvas.png", label: "Canvas" },
        { file: ".scratch/readme-shots/mob-zoom.png", label: "Auto-zoom and redact" },
        { file: ".scratch/readme-shots/mob-presets.png", label: "Presets" },
      ],
    },
  ],
};
