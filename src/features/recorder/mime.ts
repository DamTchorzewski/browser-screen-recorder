/** Container and codecs to ask MediaRecorder for, best first. VP9 keeps screen text sharp at a low bitrate. */
const WITH_AUDIO = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
];
const VIDEO_ONLY = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];

/** The first type the browser can record, or null when it can record none of them. */
export function pickMimeType(
  isTypeSupported: (type: string) => boolean,
  withAudio: boolean,
): string | null {
  return (withAudio ? WITH_AUDIO : VIDEO_ONLY).find((t) => isTypeSupported(t)) ?? null;
}

/** Bits per second for a screen of this size: about 0.1 bit per pixel per frame at 30 fps, 2–16 Mbit/s. */
export function screenBitrate(width: number, height: number, fps = 30): number {
  const bits = width * height * fps * 0.1;
  return Math.round(Math.min(16_000_000, Math.max(2_000_000, bits)));
}
