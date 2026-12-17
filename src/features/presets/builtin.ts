import { PRESET_FORMAT, PRESET_SCHEMA_URL, presetSchema, type Preset } from "./schema";

/**
 * The built-in gallery: one preset per place a screen recording usually goes. Each sets the aspect, a
 * backdrop from the Studio Ember hues, the frame, the camera bubble and the export that suits the platform.
 */
const cursor = { smooth: true, size: 1.25, clicks: true, hideIdle: true };

const RAW: Omit<Preset, "format" | "version" | "$schema">[] = [
  {
    name: "YouTube",
    description: "16:9 at 1080p60 with the Ember backdrop and a round camera in the corner.",
    style: {
      aspect: "16:9",
      background: { kind: "gradient", from: "#ff7a59", to: "#9b6bff", angle: 135 },
      padding: 96,
      radius: 18,
      shadow: { size: 60, opacity: 0.45 },
      camera: { visible: true, position: "bottom-right", shape: "circle", size: 240, ring: true },
      cursor,
    },
    export: { format: "mp4", resolution: 1080, fps: 60, quality: "high", preferAv1: false },
  },
  {
    name: "LinkedIn",
    description: "Square for the feed, a warm backdrop, room around the window for the caption.",
    style: {
      aspect: "1:1",
      background: { kind: "gradient", from: "#ffb547", to: "#ff5e7a", angle: 135 },
      padding: 84,
      radius: 20,
      shadow: { size: 56, opacity: 0.4 },
      camera: { visible: true, position: "bottom-left", shape: "circle", size: 260, ring: true },
      cursor,
    },
    export: { format: "mp4", resolution: 1080, fps: 30, quality: "standard", preferAv1: false },
  },
  {
    name: "X",
    description: "16:9 on graphite, tight padding so text stays readable on a phone.",
    style: {
      aspect: "16:9",
      background: { kind: "gradient", from: "#2a2734", to: "#0d0c11", angle: 180 },
      padding: 56,
      radius: 14,
      shadow: { size: 48, opacity: 0.5 },
      camera: { visible: true, position: "top-right", shape: "rounded", size: 220, ring: true },
      cursor,
    },
    export: { format: "mp4", resolution: 1080, fps: 30, quality: "standard", preferAv1: false },
  },
  {
    name: "Shorts",
    description: "9:16 for Shorts, Reels and TikTok, with a big camera bubble.",
    style: {
      aspect: "9:16",
      background: { kind: "gradient", from: "#ff5e7a", to: "#2a1b3d", angle: 160 },
      padding: 40,
      radius: 24,
      shadow: { size: 60, opacity: 0.5 },
      camera: { visible: true, position: "bottom-right", shape: "circle", size: 340, ring: true },
      cursor: { ...cursor, size: 1.5 },
    },
    export: { format: "mp4", resolution: 1080, fps: 30, quality: "high", preferAv1: false },
  },
  {
    name: "Instagram",
    description: "4:5 portrait for the feed, violet backdrop, rounded camera.",
    style: {
      aspect: "4:5",
      background: { kind: "gradient", from: "#9b6bff", to: "#1d1b25", angle: 150 },
      padding: 64,
      radius: 22,
      shadow: { size: 56, opacity: 0.45 },
      camera: { visible: true, position: "bottom-left", shape: "rounded", size: 260, ring: true },
      cursor,
    },
    export: { format: "mp4", resolution: 1080, fps: 30, quality: "standard", preferAv1: false },
  },
  {
    name: "README GIF",
    description: "A short loop for docs and pull requests: light backdrop, no camera, 480p GIF.",
    style: {
      aspect: "source",
      background: { kind: "gradient", from: "#f0eef4", to: "#c9c3d6", angle: 180 },
      padding: 40,
      radius: 12,
      shadow: { size: 32, opacity: 0.3 },
      camera: { visible: false, position: "bottom-right", shape: "circle", size: 200, ring: true },
      cursor: { ...cursor, size: 1.5 },
    },
    export: { format: "gif", resolution: 480, fps: 15, quality: "standard", preferAv1: false },
  },
  {
    name: "Clean",
    description: "Just the recording: no backdrop, no frame, the smooth cursor kept.",
    style: {
      aspect: "source",
      background: { kind: "solid", color: "#0d0c11" },
      padding: 0,
      radius: 0,
      shadow: { size: 0, opacity: 0 },
      camera: { visible: true, position: "bottom-right", shape: "circle", size: 220, ring: true },
      cursor,
    },
    export: { format: "mp4", resolution: 1080, fps: 30, quality: "standard", preferAv1: false },
  },
];

/** Validated once at load, so a typo here fails every test instead of a user's import. */
export const BUILTIN_PRESETS: readonly Preset[] = RAW.map((p) =>
  presetSchema.parse({ $schema: PRESET_SCHEMA_URL, format: PRESET_FORMAT, version: 1, ...p }),
);
