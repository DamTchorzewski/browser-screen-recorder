// Packages a release: zips dist/ into release/framecraft-<tag>-web.zip, writes release/SHA256SUMS.txt and the
// notes of this tag only (release-notes.md, git-cliff --latest). Called by .github/workflows/release.yml:
//   pnpm release:package v1.0.0
// Standard: reops/standards/open-source.md (release.yml)

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const tag = process.argv[2];
if (!tag || !/^v\d+\.\d+\.\d+(-[\w.]+)?$/.test(tag)) {
  console.error("usage: pnpm release:package v1.2.3");
  process.exit(2);
}
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
if (`v${version}` !== tag.replace(/-.*/, "") && `v${version}` !== tag) {
  console.error(
    `package.json says ${version}, the tag is ${tag}: bump the version in the release commit.`,
  );
  process.exit(1);
}

rmSync("release", { recursive: true, force: true });
mkdirSync("release");
const zip = `framecraft-${tag}-web.zip`;
execFileSync("zip", ["-qr", path.join("..", "release", zip), "."], {
  cwd: "dist",
  stdio: "inherit",
});

const sums = readdirSync("release")
  .map(
    (file) =>
      `${createHash("sha256")
        .update(readFileSync(path.join("release", file)))
        .digest("hex")}  ${file}`,
  )
  .join("\n");
writeFileSync(path.join("release", "SHA256SUMS.txt"), `${sums}\n`);

const notes = execFileSync("pnpm", ["exec", "git-cliff", "--latest", "--strip", "header"], {
  encoding: "utf8",
});
writeFileSync("release-notes.md", notes);
console.log(`- release/${zip}, release/SHA256SUMS.txt, release-notes.md`);
