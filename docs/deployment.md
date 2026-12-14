# Deployment

How FrameCraft is released and hosted. The repository settings that go with it are in [repository.md](repository.md).

## Flow

| Event             | Workflow      | What happens                                                                  |
| ----------------- | ------------- | ----------------------------------------------------------------------------- |
| pull request      | `ci.yml`      | format, lint, typecheck, unit, audit, e2e                                     |
| push to `develop` | `deploy.yml`  | CI without e2e, build (artifact `dist-<run id>`), no upload                   |
| push to `main`    | `deploy.yml`  | CI with e2e, build, upload to Firebase Hosting, `pnpm health`                 |
| tag `v*`          | `release.yml` | CI with e2e, build, GitHub Release with the zipped build and `SHA256SUMS.txt` |
| Monday 06:00 UTC  | `weekly.yml`  | `pnpm health` against the live demo; a failure opens a `weekly-failure` issue |

## Releasing a version

1. On a working branch: bump `version` in `package.json`, run `pnpm changelog`, commit
   `chore(release): vX.Y.Z`, merge it into `develop` with its PR.
2. Release PR `develop` → `main`, merged with **Create a merge commit**, then fast-forward `develop` to `main`.
3. Tag the merge commit of `main`: `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`.

## Hosting

Firebase Hosting (Spark plan), `framecraft.damreboot.pl`, serving `dist/`. `firebase.json` sets the security
headers, caching (`/assets/**` for a year, HTML `no-cache`) and the SPA rewrite. By hand:
`pnpm deploy:firebase [<project>]` builds, deploys and runs the health check.

**Rollback:** Firebase console → Hosting → release history → roll back (instant).

## Variables and secrets

The app reads no variable; only the scripts do.

| Name                       | Kind     | Where                      | Required  | Empty means                                       |
| -------------------------- | -------- | -------------------------- | --------- | ------------------------------------------------- |
| `SITE_URL`                 | variable | repository, `.env.local`   | no        | `https://framecraft.damreboot.pl`                 |
| `FIREBASE_PROJECT`         | variable | `production`, `.env.local` | deploy    | the deploy stops with a message                   |
| `FIREBASE_SERVICE_ACCOUNT` | secret   | `production`               | CI deploy | the upload fails (a laptop uses `firebase login`) |
