import { z } from "zod";
import { outputSize, type Size } from "@/engine/compositor/layout";
import type { Aspect } from "@/engine/compositor/style";

export const EXPORT_FORMATS = ["mp4", "webm", "gif"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** Video codecs FrameCraft can export, in the order they are tried for each container. */
export const VIDEO_CODECS_BY_FORMAT = {
  mp4: ["avc", "av1", "vp9"],
  webm: ["vp9", "av1", "vp8"],
} as const;
export const AUDIO_CODECS_BY_FORMAT = {
  mp4: ["aac", "opus"],
  webm: ["opus"],
} as const;

/** Shorter side of the output, in pixels. */
export const VIDEO_RESOLUTIONS = [720, 1080, 1440, 2160] as const;
export const GIF_RESOLUTIONS = [360, 480, 720] as const;
export const VIDEO_FRAME_RATES = [24, 30, 60] as const;
export const GIF_FRAME_RATES = [10, 15, 20] as const;

export const exportSettingsSchema = z.object({
  format: z.enum(EXPORT_FORMATS),
  /** Shorter side in pixels; the longer side follows the project aspect. */
  resolution: z.number().int().min(144).max(2160),
  fps: z.number().int().min(1).max(60),
  /** `high` doubles the bitrate of `standard`; GIF ignores it. */
  quality: z.enum(["standard", "high"]),
  /** For MP4: prefer AV1 (smaller, slower, less compatible) over H.264. */
  preferAv1: z.boolean(),
});
export type ExportSettings = z.infer<typeof exportSettingsSchema>;

export function defaultExportSettings(format: ExportFormat = "mp4"): ExportSettings {
  return format === "gif"
    ? { format, resolution: 480, fps: 15, quality: "standard", preferAv1: false }
    : { format, resolution: 1080, fps: 30, quality: "standard", preferAv1: false };
}

/** The frame size of an export: the project aspect at the chosen short side. */
export function exportSize(aspect: Aspect, source: Size, resolution: number): Size {
  return outputSize(aspect, source, resolution);
}

/** Frames in an export: one per 1/fps of the duration, at least one. */
export function frameCount(durationSeconds: number, fps: number): number {
  return Math.max(1, Math.round(durationSeconds * fps));
}

/** The timestamp of every output frame, in seconds. */
export function frameTimes(durationSeconds: number, fps: number): number[] {
  const n = frameCount(durationSeconds, fps);
  return Array.from({ length: n }, (_, i) => i / fps);
}

/**
 * Video bitrate in bits per second: about 0.1 bit per pixel per frame for screen content at the standard quality
 * (sharp text, few moving pixels), so 1080p30 is 6 Mbit/s; high doubles it. Clamped to 1-80 Mbit/s.
 */
export function videoBitrate(size: Size, fps: number, quality: ExportSettings["quality"]): number {
  const bitsPerPixel = quality === "high" ? 0.2 : 0.1;
  const raw = size.width * size.height * fps * bitsPerPixel;
  return Math.round(Math.min(80e6, Math.max(1e6, raw)));
}

/** A rough file size estimate in bytes (video + 128 kbit/s audio), shown before the export starts. */
export function estimateBytes(
  settings: ExportSettings,
  size: Size,
  durationSeconds: number,
  hasAudio: boolean,
): number {
  if (settings.format === "gif") {
    // Screen GIFs compress to roughly 0.6 bytes per pixel per frame after LZW.
    return Math.round(size.width * size.height * frameCount(durationSeconds, settings.fps) * 0.6);
  }
  const bits =
    (videoBitrate(size, settings.fps, settings.quality) + (hasAudio ? 128_000 : 0)) *
    durationSeconds;
  return Math.round(bits / 8);
}

/** `Onboarding demo` + mp4 → `Onboarding demo.mp4`, with characters no file system accepts replaced. */
export function exportFileName(projectName: string, format: ExportFormat): string {
  const safe = projectName
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return `${safe || "FrameCraft"}.${format}`;
}
