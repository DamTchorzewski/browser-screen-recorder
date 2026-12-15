import type { FrameCraftDb, StoredPreset } from "@/db/schema";
import { presetSchema, type Preset } from "./schema";

/** The user's presets in IndexedDB, newest first. */
export class PresetRepository {
  constructor(
    private readonly db: FrameCraftDb,
    private readonly now: () => number = Date.now,
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  list(): Promise<StoredPreset[]> {
    return this.db.presets.orderBy("createdAt").reverse().toArray();
  }

  /** Saves a preset (validated again: it may come from a file) and returns its id. */
  async add(preset: Preset): Promise<string> {
    const id = this.newId();
    await this.db.presets.add({ id, createdAt: this.now(), preset: presetSchema.parse(preset) });
    return id;
  }

  async remove(id: string): Promise<void> {
    await this.db.presets.delete(id);
  }
}
