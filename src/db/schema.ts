import Dexie, { type EntityTable } from "dexie";
import type { ProjectStyle } from "@/engine/compositor/style";
import type { CursorTrack } from "@/engine/analysis/track";
import type { Edit } from "@/engine/timeline/edit";
import type { TrackKind } from "@/engine/storage/media-store";
import type { Preset } from "@/features/presets/schema";

/** What was recorded for one track. The media itself is in OPFS (engine/storage). */
export interface TrackInfo {
  kind: TrackKind;
  mimeType: string;
  width: number;
  height: number;
  /** Milliseconds after the start of the screen track at which this track starts (camera sync). */
  offsetMs: number;
  hasAudio: boolean;
  /** Audio ducking while recording: the gain the screen sound went down to while you spoke. Missing: not ducked. */
  ducking?: number;
}

export type ProjectStatus = "recording" | "ready" | "interrupted";

export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  createdAt: number;
  updatedAt: number;
  /** Length of the recording without pauses, measured while recording (WebM files carry no duration). */
  durationMs: number;
  tracks: TrackInfo[];
  /** A small WebP of the first second, for the project list. */
  thumbnail?: Blob;
  /** Bytes in OPFS, updated when the recording stops. */
  sizeBytes: number;
  /** Brought in as a file (Import a video) rather than recorded in this browser. */
  imported?: boolean;
  /** The look (background, padding, camera bubble). Missing on projects from before M2: read it with parseStyle. */
  style?: ProjectStyle;
  /** The cut: kept segments, speeds and zooms. Missing until the first edit: read it with parseEdit. */
  edit?: Edit;
  /** Where the cursor was and where it clicked, found by Auto-zoom. Missing until it ran. */
  cursor?: CursorTrack;
}

/** A file the user brought in, such as a background image. Kept until no project uses it. */
export interface Asset {
  id: string;
  kind: "background";
  name: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: number;
}

/** A preset the user saved or imported (the built-in gallery is in the code). */
export interface StoredPreset {
  id: string;
  createdAt: number;
  preset: Preset;
}

/** The IndexedDB database. Bump the version and add an upgrade when a field changes meaning. */
export class FrameCraftDb extends Dexie {
  projects!: EntityTable<Project, "id">;
  assets!: EntityTable<Asset, "id">;
  presets!: EntityTable<StoredPreset, "id">;

  constructor(name = "framecraft") {
    super(name);
    this.version(1).stores({
      projects: "id, updatedAt, status",
    });
    // v2 (M2): background images. The project style needs no index and no upgrade: parseStyle fills it in.
    this.version(2).stores({
      projects: "id, updatedAt, status",
      assets: "id, kind, createdAt",
    });
    // v3 (M6): the user's presets.
    this.version(3).stores({
      projects: "id, updatedAt, status",
      assets: "id, kind, createdAt",
      presets: "id, createdAt",
    });
  }
}

export const db = new FrameCraftDb();
