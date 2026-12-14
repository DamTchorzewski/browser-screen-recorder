/** The size of a thumbnail that fits `max` × `max` and keeps the aspect ratio. */
export function fitSize(
  width: number,
  height: number,
  max: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: max, height: Math.round((max * 9) / 16) };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Draws the current frame of a playing video into a small WebP. */
export async function grabThumbnail(video: HTMLVideoElement, max = 480): Promise<Blob | null> {
  if (!video.videoWidth) return null;
  const size = fitSize(video.videoWidth, video.videoHeight, max);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")?.drawImage(video, 0, 0, size.width, size.height);
  return new Promise((resolve) => {
    canvas.toBlob(resolve, "image/webp", 0.8);
  });
}
