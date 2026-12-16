/** A recorded track of a project: the screen, or the camera. */
export type TrackKind = "screen" | "camera";

/**
 * Where recordings live. Each chunk a MediaRecorder hands over is written as its own file at once, so a crash
 * or a closed tab loses at most the chunk in flight (one second). The track is the chunks in order; WebM and
 * fragmented MP4 chunks of one recorder concatenate into one valid stream.
 */
export interface MediaStore {
  writeChunk(projectId: string, track: TrackKind, index: number, data: Blob): Promise<void>;
  /** The whole track as one Blob (lazy: the browser reads the files only when the Blob is read). */
  readTrack(projectId: string, track: TrackKind, mimeType: string): Promise<Blob | null>;
  /** Number of chunks stored for a track (used to recover an interrupted recording). */
  countChunks(projectId: string, track: TrackKind): Promise<number>;
  /** Bytes used by one project. */
  size(projectId: string): Promise<number>;
  deleteProject(projectId: string): Promise<void>;
}

/** `7` → `000007.chunk`: names sort in recording order. */
export function chunkName(index: number): string {
  return `${String(index).padStart(6, "0")}.chunk`;
}

/** Sorts chunk file names in recording order and drops anything that is not a chunk. */
export function orderChunks(names: Iterable<string>): string[] {
  return [...names].filter((n) => /^\d{6}\.chunk$/.test(n)).sort();
}
