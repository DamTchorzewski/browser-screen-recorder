# Deployment

How FrameCraft is released and hosted. The repository settings that go with it are in [repository.md](repository.md).

## Flow

| Event             | Workflow      | What happens                                                                  |
| ----------------- | ------------- | ----------------------------------------------------------------------------- |
| pull request      | `ci.yml`      | format, lint, typecheck, unit, audit, e2e                                     |
| push to `develop` | `deploy.yml`  | CI without e2e, build (artifact `dist-<run id>`), no upload                   |
| push to `main`    | `deploy.yml`  | CI with e2e, build, keyless upload to Firebase Hosting, post-deploy check     |
| tag `v*`          | `release.yml` | CI with e2e, build, GitHub Release with the zipped build and `SHA256SUMS.txt` |
| Monday 06:00 UTC  | `weekly.yml`  | `pnpm health` against the live demo; a failure opens a `weekly-failure` issue |

## Releasing a version

1. On `chore/release-vX.Y.Z` from `develop`: bump `version` in `package.json`, `pnpm changelog`, write
   `docs/releases/vX.Y.Z.md` (highlights) for a minor or major, commit `chore(release): vX.Y.Z`, merge it into
   `develop` with its PR.
2. A pre-release (`vX.Y.Z-rc.N`) can be tagged on `develop` first: `release.yml` builds it and publishes a
   pre-release with the zipped build and `SHA256SUMS.txt`, which proves the workflow before the real release.
3. Release PR `develop` → `main` (only on the owner's word), merged with **Create a merge commit**; `deploy.yml`
   deploys `main` and checks the live site; then fast-forward `develop` to `main`.
4. Tag the merge commit of `main`: `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`; `release.yml` runs the
   full CI and publishes the GitHub Release.

## Hosting

Firebase Hosting (Spark plan), `framecraft.damreboot.pl`, serving `dist/`. `firebase.json` sets the security
headers, caching (`/assets/**` for a year, HTML `no-cache`) and the SPA rewrite. By hand:
`pnpm deploy:firebase [<project>]` builds, deploys and runs the health check.

**Rollback:** Firebase console → Hosting → release history → roll back (instant).

## Variables and secrets

The app reads no variable; only the scripts do.

| Name                             | Kind     | Where                      | Required  | Empty means                                             |
| -------------------------------- | -------- | -------------------------- | --------- | ------------------------------------------------------- |
| `SITE_URL`                       | variable | repository, `.env.local`   | no        | `https://framecraft.damreboot.pl`                       |
| `FIREBASE_PROJECT`               | variable | `production`, `.env.local` | deploy    | the deploy stops with a message                         |
| `GCP_SERVICE_ACCOUNT`            | variable | `production`               | CI deploy | the Google login fails (a laptop uses `firebase login`) |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | variable | `production`               | CI deploy | the Google login fails                                  |
| `EXPECT_COMMIT`                  | env      | set by `deploy.yml`        | no        | `pnpm health` does not wait for a given commit          |

## Keyless deploy

There is no deploy key. The organisation blocks service account keys, and a key is a long-lived secret anyway, so
the `deploy` job signs in with **Workload Identity Federation**: `permissions: id-token: write` gives the job a
GitHub OIDC token, `google-github-actions/auth` trades it for short-lived credentials of the service account
`GCP_SERVICE_ACCOUNT` (role Firebase Hosting Admin) through the pool provider `GCP_WORKLOAD_IDENTITY_PROVIDER`,
which only trusts this repository, and firebase-tools reads them from `GOOGLE_APPLICATION_CREDENTIALS`. The pool and
the account were made once in Cloud Shell with `reops/.scratch/firebase-keyless-setup.sh`.

## Post-deploy check

`pnpm build` writes `dist/version.json` (`version` from `package.json`, `commit`). After the upload, the deploy job
runs `pnpm health` with `EXPECT_COMMIT` set to the pushed commit: it polls `/version.json` for up to three minutes
until the live site serves that commit, then checks the pages, the headers, the caching, the manifest and service
worker and the TLS certificate. A deploy that did not reach the live site therefore fails the run.
