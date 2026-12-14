import type { FrameCraftDb, Project, TrackInfo } from "@/db/schema";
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

  async setThumbnail(id: string, thumbnail: Blob): Promise<void> {
    await this.db.projects.update(id, { thumbnail });
  }

  async rename(id: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("A project needs a name.");
    await this.db.projects.update(id, { name: trimmed.slice(0, 120), updatedAt: this.now() });
  }

  async remove(id: string): Promise<void> {
    await this.media.deleteProject(id);
    await this.db.projects.delete(id);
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
