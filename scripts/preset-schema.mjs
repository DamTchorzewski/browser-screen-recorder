// Rewrites public/schemas/preset-v1.json from the Zod schema (src/features/presets/schema.ts).
import { spawnSync } from "node:child_process";

const result = spawnSync("pnpm", ["exec", "vitest", "run", "src/features/presets/schema.test.ts"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, UPDATE_PRESET_SCHEMA: "1" },
});
process.exit(result.status ?? 1);
