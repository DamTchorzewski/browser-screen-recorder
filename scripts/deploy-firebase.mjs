// Builds the app and deploys dist/ to Firebase Hosting
// (free Spark plan), then runs the health check.
//   pnpm deploy:firebase                      build, deploy, check (project from FIREBASE_PROJECT)
//   pnpm deploy:firebase <project-id>         the same for an explicit project
//   pnpm deploy:firebase --skip-build         deploy what is already built
//                                             (GitHub Actions: the artifact of the Build job)
//   pnpm deploy:firebase --no-health          skip the health check (CI runs it as its own step)
//
// The project id: the argument, else FIREBASE_PROJECT in the environment, else a FIREBASE_PROJECT= line
// in .env.local. There is no default: the id is never written in the source. Hosting serves dist/, as set in the tracked firebase.json
// (security headers, CSP, caching, SPA rewrite). The site address defaults to the demo address
// (SITE_URL overrides it), like in the workflows.
//
// Login, no key files: on a laptop `npx firebase-tools login` once, or Application Default Credentials
// (`gcloud auth application-default login`). In CI the google-github-actions/auth step (Workload Identity
// Federation) sets GOOGLE_APPLICATION_CREDENTIALS, which firebase-tools reads from the environment.
// Standard: reops/standards/firebase-hosting.md

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Exact version on purpose: a deploy tool must not change between two runs. Bump it by hand. */
const FIREBASE_TOOLS = "firebase-tools@15.39.0";

/** The address the site is built for and checked at (the same default as the GitHub workflows). */
const DEFAULT_SITE = "https://framecraft.damreboot.pl";
/** FIREBASE_PROJECT from the environment, or from a line of .env.local (nothing else is read from it). */
const localProject = () => {
  try {
    const line = readFileSync(".env.local", "utf8")
      .split(/\r?\n/)
      .find((l) => l.startsWith("FIREBASE_PROJECT="));
    return (
      line
        ?.slice("FIREBASE_PROJECT=".length)
        .trim()
        .replace(/^["']|["']$/g, "") || undefined
    );
  } catch {
    return undefined;
  }
};

const args = process.argv.slice(2);
const skipBuild = args.includes("--skip-build");
const skipHealth = args.includes("--no-health");
const project =
  args.find((a) => !a.startsWith("--")) ?? process.env.FIREBASE_PROJECT ?? localProject();
if (!project || !/^[a-z0-9-]+$/.test(project)) {
  console.error(
    "FIREBASE_PROJECT is not set.\nusage: pnpm deploy:firebase [<firebase-project-id>] [--skip-build]\n  the project id may also be FIREBASE_PROJECT in the environment or in .env.local",
  );
  process.exit(2);
}
const siteUrl = process.env.SITE_URL ?? DEFAULT_SITE;

/** Runs a command and returns its exit code. */
const exec = (command, args, env = {}) => {
  console.log(`\n$ ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, ...env },
  });
  return result.status ?? 1;
};
const run = (command, args, env) => {
  const code = exec(command, args, env);
  if (code !== 0) process.exit(code);
};

if (!skipBuild) run("pnpm", ["build"]);

run("npx", [
  "--yes",
  FIREBASE_TOOLS,
  "deploy",
  "--only",
  "hosting",
  "--project",
  project,
  "--non-interactive",
]);

if (!skipHealth) run("node", ["scripts/health-check.mjs", siteUrl]);
