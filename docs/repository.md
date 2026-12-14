# Repository settings

What is set by hand on GitHub for `DamTchorzewski/browser-screen-recorder` (settings cannot live in the files), as an owner
checklist. The rules behind each item: `reops/standards/github-settings.md` and `reops/standards/open-source.md`.
Created on 2026-12-14 as a **private** repository with `main` and `develop`; nothing below has been changed yet.

## About

- **Description:** `Local-first, open-source screen recorder & studio beautifier. Auto-zoom, smart blur, and WebCodecs
export right in your browser.` (already set by `gh repo create`)
- **Website:** `https://framecraft.damreboot.pl` (after the Firebase step below)
- **Topics:** `vue3`, `typescript`, `screen-recorder`, `webcodecs`, `video-editor`, `local-first`, `pinia`, `canvas`,
  `webgl`, `mediabunny`, `open-source`, `productivity`
- Show _Releases_ and _Packages_, hide _Deployments_.

```bash
gh repo edit DamTchorzewski/browser-screen-recorder --homepage https://framecraft.damreboot.pl \
  --add-topic vue3,typescript,screen-recorder,webcodecs,video-editor,local-first,pinia,canvas,webgl,mediabunny,open-source,productivity
```

## Checklist (now, while private)

- [ ] **1 Pull requests** (Settings → General → Pull Requests): _Allow merge commits_ (message: pull request title and
      description) and _Allow rebase merging_ on, _Allow squash merging_ off, _Automatically delete head branches_
      off; pull request creation: _Collaborators only_.
- [ ] **2 Rulesets** (Settings → Rules → Rulesets), solo profile:
  - `Protect history` on `main`, `develop`: restrict deletions, block force pushes; no bypass.
  - `Protect main` on `main`: require a pull request (0 approvals, dismiss stale, resolve conversations), merge method
    **merge** only, required checks `CI / Format, lint, types, unit tests, audit` and
    `CI / End-to-end (desktop + mobile, WCAG 2.2 AA, CSP, fake media)`; bypass: Repository admin, pull requests only.
  - `Protect develop` on `develop`: the same pull request rule, merge method **rebase** only, the same two checks,
    branch up to date; bypass: Repository admin, always.
- [ ] **3 Environment `production`** (Settings → Environments → New environment): Deployment branches → Selected →
      `main`; secret `FIREBASE_SERVICE_ACCOUNT`, variable `FIREBASE_PROJECT` (see [deployment.md](deployment.md)).
- [ ] **4 Actions** (Settings → Actions → General): workflow permissions _Read repository contents and packages_;
      fork pull request workflows: _Require approval for all outside collaborators_.
- [ ] **5 Default branch** `main` (already, created that way).
- [ ] **6 Code security**: Dependabot alerts, Dependabot security updates, secret scanning, push protection (whatever
      the Free plan unlocks on a private repository). `.github/dependabot.yml` is in the repository.
- [ ] **Features**: Wiki off, Projects off, Issues on; Discussions stays off until the launch.
- [ ] **Labels**: `bug`, `enhancement`, `documentation`, `good first issue`, `help wanted`, `question`, `breaking`
      (the first six exist by default):

```bash
gh label create breaking --repo DamTchorzewski/browser-screen-recorder --color B60205 --description "Breaks a file format, setting or API"
```

## Firebase and DNS (owner)

1. Firebase console → **Add project** (Analytics off) → Build → Hosting → Get started.
2. Hosting → **Add custom domain** `framecraft.damreboot.pl`; add the records Firebase shows at the DNS host of
   `damreboot.pl`.
3. Google Cloud → IAM → Service accounts → new account with the **Firebase Hosting Admin** role → Keys → JSON.
4. GitHub environment `production`: the JSON as `FIREBASE_SERVICE_ACCOUNT`, the project id as `FIREBASE_PROJECT`.

Until this is done a release to `main` fails at the upload step and the weekly health check fails (both visibly);
disable `Weekly` in Actions until the demo exists if the issue it opens is noise.

## At the launch (`v1.0.0`, after the checklist in [status.md](status.md))

- [ ] **Social preview** (Settings → General → Social preview): upload `docs/images/social-preview.png` (1280 × 640).
- [ ] **Discussions** on, categories: Announcements, Q&A, Ideas, Show and tell.
- [ ] **Private vulnerability reporting** on (Settings → Code security) and **CodeQL default setup**.
- [ ] Pull request creation: _All users_; fork workflows from first-time contributors need approval.
- [ ] `gitleaks detect` over the history, then **Settings → General → Danger Zone → Change visibility → Public**.
- [ ] Add FrameCraft to the `DamTchorzewski` profile README.
