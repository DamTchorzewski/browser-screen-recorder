import type { ExportJob, ExportProgress, ExportResult } from "@/engine/codec/export-job";

/** Messages between the editor and the export worker. */
export type ToWorker = { type: "start"; job: ExportJob } | { type: "cancel" };

export type FromWorker =
  | { type: "progress"; progress: ExportProgress }
  | { type: "done"; result: ExportResult }
  | { type: "error"; message: string; cancelled: boolean };
