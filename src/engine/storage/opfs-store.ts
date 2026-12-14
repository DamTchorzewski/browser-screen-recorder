import { chunkName, orderChunks, type MediaStore, type TrackKind } from "./media-store";

const ROOT = "projects";

/** MediaStore on the Origin Private File System: `projects/<id>/<track>/000001.chunk`. */
export class OpfsMediaStore implements MediaStore {
  private async projectDir(projectId: string, create: boolean): Promise<FileSystemDirectoryHandle> {
    const root = await navigator.storage.getDirectory();
    const projects = await root.getDirectoryHandle(ROOT, { create: true });
    return projects.getDirectoryHandle(projectId, { create });
  }

  private async trackDir(
    projectId: string,
    track: TrackKind,
    create: boolean,
  ): Promise<FileSystemDirectoryHandle | null> {
    try {
      const project = await this.projectDir(projectId, create);
      return await project.getDirectoryHandle(track, { create });
    } catch (error) {
      if (!create && error instanceof DOMException && error.name === "NotFoundError") return null;
      throw error;
    }
  }

  async writeChunk(projectId: string, track: TrackKind, index: number, data: Blob): Promise<void> {
    const dir = await this.trackDir(projectId, track, true);
    if (!dir) throw new Error("could not open the track folder");
    const file = await dir.getFileHandle(chunkName(index), { create: true });
    const writable = await file.createWritable();
    await writable.write(data);
    await writable.close();
  }

  private async files(projectId: string, track: TrackKind): Promise<File[]> {
    const dir = await this.trackDir(projectId, track, false);
    if (!dir) return [];
    const names: string[] = [];
    for await (const name of dir.keys()) names.push(name);
    return Promise.all(
      orderChunks(names).map(async (name) => (await dir.getFileHandle(name)).getFile()),
    );
  }

  async readTrack(projectId: string, track: TrackKind, mimeType: string): Promise<Blob | null> {
    const files = await this.files(projectId, track);
    return files.length ? new Blob(files, { type: mimeType }) : null;
  }

  async countChunks(projectId: string, track: TrackKind): Promise<number> {
    return (await this.files(projectId, track)).length;
  }

  async size(projectId: string): Promise<number> {
    const tracks: TrackKind[] = ["screen", "camera"];
    const sizes = await Promise.all(
      tracks.map(async (t) => (await this.files(projectId, t)).reduce((s, f) => s + f.size, 0)),
    );
    return sizes.reduce((a, b) => a + b, 0);
  }

  async deleteProject(projectId: string): Promise<void> {
    const root = await navigator.storage.getDirectory();
    try {
      const projects = await root.getDirectoryHandle(ROOT);
      await projects.removeEntry(projectId, { recursive: true });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotFoundError")) throw error;
    }
  }
}

/** An in-memory MediaStore for unit tests. */
export class MemoryMediaStore implements MediaStore {
  readonly chunks = new Map<string, Blob>();

  private key(projectId: string, track: TrackKind, index: number): string {
    return `${projectId}/${track}/${chunkName(index)}`;
  }

  private list(projectId: string, track: TrackKind): Blob[] {
    const prefix = `${projectId}/${track}/`;
    return [...this.chunks.keys()]
      .filter((k) => k.startsWith(prefix))
      .sort()
      .map((k) => this.chunks.get(k) as Blob);
  }

  writeChunk(projectId: string, track: TrackKind, index: number, data: Blob): Promise<void> {
    this.chunks.set(this.key(projectId, track, index), data);
    return Promise.resolve();
  }

  readTrack(projectId: string, track: TrackKind, mimeType: string): Promise<Blob | null> {
    const parts = this.list(projectId, track);
    return Promise.resolve(parts.length ? new Blob(parts, { type: mimeType }) : null);
  }

  countChunks(projectId: string, track: TrackKind): Promise<number> {
    return Promise.resolve(this.list(projectId, track).length);
  }

  size(projectId: string): Promise<number> {
    const all = [...this.list(projectId, "screen"), ...this.list(projectId, "camera")];
    return Promise.resolve(all.reduce((s, b) => s + b.size, 0));
  }

  deleteProject(projectId: string): Promise<void> {
    for (const key of [...this.chunks.keys()]) {
      if (key.startsWith(`${projectId}/`)) this.chunks.delete(key);
    }
    return Promise.resolve();
  }
}
