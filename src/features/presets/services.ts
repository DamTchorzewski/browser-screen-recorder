import { db } from "@/db/schema";
import { PresetRepository } from "./repository";

/** The app-wide instance (tests build their own). */
export const presets = new PresetRepository(db);
