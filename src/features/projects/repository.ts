import type { Asset, FrameCraftDb, Project, TrackInfo } from "@/db/schema";
import { styleSchema, type ProjectStyle } from "@/engine/compositor/style";
import { cursorTrackSchema, type CursorTrack } from "@/engine/analysis/track";
import { editSchema, type Edit } from "@/engine/timeline/edit";
import type { MediaStore } from "@/engine/storage/media-store";

const nameFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** `Recording, 14 Dec 2026, 17:20`: the default name of a new project. */
export function defaultProjectName(date: Date): string {
  return `Recording, ${nameFormatter.format(date)}`;
}

/** Project metadata (Dexie) and media (OPFS) kept in step. */
export class ProjectRepository {
  constructor(
    private readonly db: FrameCraftDb,
    private readonly media: MediaStore,
    private readonly now: () => number = Date.now,
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  list(): Promise<Project[]> {
    return this.db.projects.orderBy("updatedAt").reverse().toArray();
  }

  get(id: string): Promise<Project | undefined> {
    return this.db.projects.get(id);
  }

  async create(tracks: TrackInfo[]): Promise<Project> {
    const now = this.now();
    const project: Project = {
      id: this.newId(),
      name: defaultProjectName(new Date(now)),
      status: "recording",
      createdAt: now,
      updatedAt: now,
      durationMs: 0,
      tracks,
      sizeBytes: 0,
    };
    await this.db.projects.add(project);
    return project;
  }

  /** Saves the measured duration while recording, so an interrupted project keeps it. */
  async updateDuration(id: string, durationMs: number): Promise<void> {
    await this.db.projects.update(id, { durationMs });
  }

  async finish(id: string, durationMs: number): Promise<void> {
    await this.db.projects.update(id, {
      status: "ready",
      durationMs,
      sizeBytes: await this.media.size(id),
      updatedAt: this.now(),
    });
  }

  /**
   * A video recorded elsewhere (a phone's own screen recorder, another app) as a project: the file is stored as
   * the screen track, unchanged, and the project is ready to edit and export.
   */
  async importVideo(
    file: Blob & { name?: string },
    video: {
      mimeType: string;
      width: number;
      height: number;
      durationMs: number;
      hasAudio: boolean;
    },
  ): Promise<Project> {
    const now = this.now();
    const base = (file.name ?? "").replace(/\.[^.]+$/, "").trim();
    const project: Project = {
      id: this.newId(),
      name: (base || defaultProjectName(new Date(now))).slice(0, 120),
      status: "ready",
      createdAt: now,
      updatedAt: now,
      durationMs: video.durationMs,
      tracks: [
        {
          kind: "screen",
          mimeType: video.mimeType,
          width: video.width,
          height: video.height,
          offsetMs: 0,
          hasAudio: video.hasAudio,
        },
      ],
      sizeBytes: file.size,
      imported: true,
    };
    await this.media.writeChunk(project.id, "screen", 0, file);
    try {
      await this.db.projects.add(project);
    } catch (e) {
      await this.media.deleteProject(project.id);
      throw e;
    }
    return project;
  }

  async setThumbnail(id: string, thumbnail: Blob): Promise<void> {
    await this.db.projects.update(id, { thumbnail });
  }

  async rename(id: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("A project needs a name.");
    await this.db.projects.update(id, { name: trimmed.slice(0, 120), updatedAt: this.now() });
  }

  /** Saves the look of a project. Throws on a style that does not validate (a bug, never user input). */
  async setStyle(id: string, style: ProjectStyle): Promise<void> {
    await this.db.projects.update(id, { style: styleSchema.parse(style), updatedAt: this.now() });
  }

  /** Saves the cut of a project. Throws on an edit that does not validate (a bug, never user input). */
  async setEdit(id: string, edit: Edit): Promise<void> {
    await this.db.projects.update(id, { edit: editSchema.parse(edit), updatedAt: this.now() });
  }

  /** Saves the cursor found in a recording. */
  async setCursor(id: string, cursor: CursorTrack): Promise<void> {
    await this.db.projects.update(id, {
      cursor: cursorTrackSchema.parse(cursor),
      updatedAt: this.now(),
    });
  }

  async remove(id: string): Promise<void> {
    const project = await this.db.projects.get(id);
    await this.media.deleteProject(id);
    await this.db.projects.delete(id);
    const bg = project?.style?.background;
    if (bg?.kind === "image") await this.removeAssetIfUnused(bg.assetId);
  }

  /** Stores a background image and returns its id. */
  async addAsset(asset: Omit<Asset, "id" | "createdAt">): Promise<string> {
    const id = this.newId();
    await this.db.assets.add({ ...asset, id, createdAt: this.now() });
    return id;
  }

  getAsset(id: string): Promise<Asset | undefined> {
    return this.db.assets.get(id);
  }

  listAssets(): Promise<Asset[]> {
    return this.db.assets.orderBy("createdAt").reverse().toArray();
  }

  /** Deletes an image that no project uses any more; returns whether it was deleted. */
  async removeAssetIfUnused(assetId: string): Promise<boolean> {
    const users = await this.db.projects
      .filter((p) => p.style?.background.kind === "image" && p.style.background.assetId === assetId)
      .count();
    if (users > 0) return false;
    await this.db.assets.delete(assetId);
    return true;
  }

  /**
   * After a crash or a closed tab, a project still marked `recording` (and not the one being recorded now)
   * becomes `interrupted`: its chunks are kept and it plays up to the last chunk written. A project with no
   * chunk at all is removed.
   */
  async recoverInterrupted(activeId?: string): Promise<number> {
    const stale = await this.db.projects.where("status").equals("recording").toArray();
    let recovered = 0;
    for (const project of stale) {
      if (project.id === activeId) continue;
      if ((await this.media.countChunks(project.id, "screen")) === 0) {
        await this.remove(project.id);
        continue;
      }
      await this.db.projects.update(project.id, {
        status: "interrupted",
        sizeBytes: await this.media.size(project.id),
      });
      recovered += 1;
    }
    return recovered;
  }
}
