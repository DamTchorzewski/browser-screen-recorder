import { ALL_FORMATS, BlobSource, Input } from "mediabunny";
import { fitSize } from "@/lib/thumbnail";
import { projects } from "./services";

/** Files the Import button offers; anything Mediabunny reads with a video track is accepted. */
export const IMPORT_ACCEPT = "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v,.mkv";
/** Larger files are refused: they would not fit the browser's storage on most phones. */
export const IMPORT_MAX_BYTES = 4 * 1024 ** 3;

export class ImportError extends Error {}

/** What the editor needs to know about a video file. */
export interface ProbedVideo {
  mimeType: string;
  width: number;
  height: number;
  durationMs: number;
  hasAudio: boolean;
}

/** Reads the size, length and sound of a video file without decoding it. */
export async function probeVideo(file: Blob): Promise<ProbedVideo> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack().catch(() => null);
    if (!video) throw new ImportError("This file has no video FrameCraft can read.");
    const duration = await input.computeDuration();
    if (!(duration > 0)) throw new ImportError("This video has no length.");
    const audio = await input.getPrimaryAudioTrack().catch(() => null);
    const mimeType = await input.getMimeType().catch(() => file.type || "video/mp4");
    // Display size: after the rotation a phone stores for portrait videos.
    return {
      mimeType: mimeType || file.type || "video/mp4",
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      durationMs: Math.round(duration * 1000),
      hasAudio: !!audio,
    };
  } catch (e) {
    if (e instanceof ImportError) throw e;
    throw new ImportError("This file is not a video FrameCraft can read (MP4, WebM or MOV).");
  } finally {
    input.dispose();
  }
}

/** A small WebP of the video a little after its start, for the project list. */
async function thumbnailOf(file: Blob): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => {
        resolve();
      };
      video.onerror = () => {
        reject(new Error("unplayable"));
      };
    });
    video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    await new Promise<void>((resolve) => {
      video.onseeked = () => {
        resolve();
      };
    });
    const size = fitSize(video.videoWidth, video.videoHeight, 480);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext("2d")?.drawImage(video, 0, 0, size.width, size.height);
    return await new Promise((resolve) => {
      canvas.toBlob(resolve, "image/webp", 0.8);
    });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Imports a video file as a project and returns its id. Throws ImportError with a sentence for the user. */
export async function importVideoFile(file: File): Promise<string> {
  if (file.size > IMPORT_MAX_BYTES) throw new ImportError("This video is larger than 4 GB.");
  const probed = await probeVideo(file);
  let project;
  try {
    project = await projects.importVideo(file, probed);
  } catch {
    throw new ImportError("There is not enough room in this browser's storage for this video.");
  }
  const thumb = await thumbnailOf(file);
  if (thumb) await projects.setThumbnail(project.id, thumb);
  return project.id;
}
