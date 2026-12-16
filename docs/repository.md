# Repository settings

What is set by hand on GitHub for `DamTchorzewski/browser-screen-recorder`: the About box, the topics, the settings of
`reops/standards/github-settings.md` plus `open-source.md`, and the deploy environment. A setting cannot live in the
repository's files, so this is the owner's checklist; tick a line when it is done. Status as of 2026-12-15.

## About

| Field       | Value                                                                                                                                                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Description | `Browser screen recorder and studio with auto-zoom, smart blur, quiet-part cuts and WebCodecs export. Vue 3 + WebGL2.`                                                                                                      |
| Website     | `https://framecraft.damreboot.pl` (set)                                                                                                                                                                                     |
| Topics      | `screen-recorder`, `screen-recording`, `screencast`, `video-editor`, `webcodecs`, `webgl`, `pwa`, `local-first`, `vue`, `vue3`, `typescript`, `vite`, `pinia`, `tailwindcss`, `canvas`, `productivity`, `open-source` (set) |
| Show        | Releases on, Packages and Deployments off                                                                                                                                                                                   |

```bash
gh repo edit DamTchorzewski/browser-screen-recorder \
  --description "Browser screen recorder and studio with auto-zoom, smart blur, quiet-part cuts and WebCodecs export. Vue 3 + WebGL2." \
  --homepage "https://framecraft.damreboot.pl"
```

## Visibility

**Private** until the launch checklist in [status.md](status.md) is complete and the owner says "wydanie". Then:
Settings → General → Danger Zone → Change visibility → Public, and add FrameCraft to the `DamTchorzewski` profile
README.

## Checklist (owner)

- [x] **1. Pull requests**: Settings → General → Pull Requests: _Allow merge commits_ (message: "Pull request title and
      description") and _Allow rebase merging_ on, _Allow squash merging_ off, _Automatically delete head branches_ off.
- [x] **2. Rulesets** (solo profile): `Protect history` (`main`, `develop`), `Protect main` (merge commit only),
      `Protect develop` (rebase only, branch up to date), with the required checks below.
- [x] **3. Environment `production`** (Deployment branches: `main`): variables `FIREBASE_PROJECT`,
      `GCP_SERVICE_ACCOUNT`, `GCP_WORKLOAD_IDENTITY_PROVIDER`; no secret ([deployment.md](deployment.md#keyless-deploy)).
- [x] **4. Actions**: Settings → Actions → General: _Workflow permissions_: _Read repository contents and packages
      permissions_. At the launch (GitHub refuses it while private): _Require approval for all outside collaborators_.
- [x] **5. Default branch** `main`.
- [x] **6. Code security**: Dependabot alerts and Dependabot security updates on. At the launch (not available while
      private): **Secret scanning**, **Push protection**, **Private vulnerability reporting** and **CodeQL default
      setup** (JavaScript/TypeScript, GitHub Actions).
- [x] **7. Pull request creation**: _Collaborators only_ while private. At the launch: _All users_, and fork pull
      requests from first-time contributors need approval to run workflows.
- [x] **Features**: Issues on, Wiki off, Projects off, Sponsorships off; **Discussions on at the launch**
      (Announcements, Q&A, Ideas, Show and tell).
- [x] **Labels**: `bug`, `enhancement`, `documentation`, `good first issue`, `help wanted`, `question`, `breaking`,
      `blocker` exist.
- [ ] **At the launch**: visibility Public; Settings → General → Social preview → `docs/images/social-preview.png`
      (1280 × 640); **Immutable releases** on; Discussions on; then the "At the launch" parts of items 4, 6 and 7.

## Firebase and DNS

Done: project `damreboot-framecraft`, custom domain `framecraft.damreboot.pl` (DNS → `damreboot-framecraft.web.app`),
keyless login made with `reops/.scratch/firebase-keyless-setup.sh` (account `github-deploy`, pool `github`, provider
limited to this repository). The first deploy happens on the merge of the release PR into `main`.

## Required checks, by name

| Workflow     | Job name on a pull request                                    | Job name when called from Build & Deploy or Release                |
| ------------ | ------------------------------------------------------------- | ------------------------------------------------------------------ |
| `ci.yml`     | `Format, lint, types, unit tests, audit`                      | `CI / Format, lint, types, unit tests, audit`                      |
| `ci.yml`     | `End-to-end (desktop + mobile, WCAG 2.2 AA, CSP, fake media)` | `CI / End-to-end (desktop + mobile, WCAG 2.2 AA, CSP, fake media)` |
| `deploy.yml` | n/a                                                           | `Build`, `Upload to Firebase Hosting` (main only)                  |

A documentation-only pull request starts no CI (`paths-ignore`); the admin merges it with the bypass.
