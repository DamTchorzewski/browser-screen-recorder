// Runs after `vite build`: enforces the size budget of dist/ and writes a summary for GitHub Actions.
// Standard: reops/standards/performance.md (size budget)

import { appendFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

/** The whole build, without the lazily loaded ffmpeg.wasm fallback (fetched only when needed). */
const BUDGET_BYTES = 8 * 1000 * 1000;
/** The JavaScript the first screen needs (entry chunk), gzip not counted. */
const ENTRY_BUDGET_BYTES = 350 * 1000;

const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else
      files.push({
        file: path.relative("dist", full).replaceAll("\\", "/"),
        size: statSync(full).size,
      });
  }
};
walk("dist");

const counted = files.filter((f) => !f.file.includes("ffmpeg-core"));
const total = counted.reduce((sum, f) => sum + f.size, 0);
const entry = files.filter((f) => /^assets\/index-[\w-]+\.js$/.test(f.file));
const entrySize = entry.reduce((sum, f) => sum + f.size, 0);
const kb = (n) => `${(n / 1000).toFixed(1)} kB`;

console.log(`- Build: ${files.length} files, ${kb(total)} (budget ${kb(BUDGET_BYTES)})`);
console.log(`- Entry JS: ${kb(entrySize)} (budget ${kb(ENTRY_BUDGET_BYTES)})`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Build size\n\n| | Size | Budget |\n| --- | --- | --- |\n| dist/ | ${kb(total)} | ${kb(BUDGET_BYTES)} |\n| entry JS | ${kb(entrySize)} | ${kb(ENTRY_BUDGET_BYTES)} |\n`,
  );
}
if (total > BUDGET_BYTES || entrySize > ENTRY_BUDGET_BYTES) {
  console.error("Size budget exceeded.");
  process.exit(1);
}
