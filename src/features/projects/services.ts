import { db } from "@/db/schema";
import { OpfsMediaStore } from "@/engine/storage/opfs-store";
import { ProjectRepository } from "./repository";

/** The app-wide instances (tests build their own with fakes). */
export const mediaStore = new OpfsMediaStore();
export const projects = new ProjectRepository(db, mediaStore);
