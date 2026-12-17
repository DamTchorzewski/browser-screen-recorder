<h1 align="center"><img src="docs/images/logo.svg" alt="" width="40" height="40" align="absmiddle"> FrameCraft</h1>

<p align="center"><b>Record your screen and get a polished video, without uploading anything.</b><br>
Auto-zoom on clicks, a smooth cursor, blur that follows secrets, cuts of the quiet parts and MP4, WebM or GIF export, all in a browser tab that also works offline.</p>

<p align="center">
  <a href="https://github.com/DamTchorzewski/browser-screen-recorder/actions/workflows/deploy.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/DamTchorzewski/browser-screen-recorder/deploy.yml?branch=main&style=flat&label=CI"></a>
  <a href="https://github.com/DamTchorzewski/browser-screen-recorder/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/DamTchorzewski/browser-screen-recorder?style=flat&color=ff5e7a&include_prereleases"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-ff5e7a?style=flat"></a>
  <a href="https://vuejs.org"><img alt="Vue 3.5" src="https://img.shields.io/badge/Vue-3.5-ff5e7a?style=flat"></a>
  <a href="https://developer.mozilla.org/docs/Web/API/WebCodecs_API"><img alt="WebCodecs" src="https://img.shields.io/badge/WebCodecs-export-ff5e7a?style=flat"></a>
  <a href="https://developer.mozilla.org/docs/Web/API/WebGL2RenderingContext"><img alt="WebGL2" src="https://img.shields.io/badge/WebGL2-compositor-ff5e7a?style=flat"></a>
  <a href="https://framecraft.damreboot.pl"><img alt="Live demo" src="https://img.shields.io/badge/demo-framecraft.damreboot.pl-ff5e7a?style=flat"></a>
</p>

<p align="center"><img src="docs/images/showcase.gif" alt="FrameCraft on a laptop and a phone: the editor zoomed in on a click, recording, export, presets and projects" width="100%"></p>

> **Status:** feature-complete for `v1.0.0` on `develop` (2026-12-15), private until the release. What works is in
> [docs/status.md](docs/status.md); the scope is in [docs/plan.md](docs/plan.md).

## Features

- **Record** a screen, window or tab with the sound of the screen, a microphone and a camera bubble; a countdown,
  pause and resume, a live microphone meter, **audio ducking** (the screen sound goes quieter while you speak), and
  every second written to disk as it is recorded, so a crash loses at most one second.
- **Import a video** (MP4, WebM, MOV) recorded anywhere else, such as a phone's own screen recorder, to edit and export.
- **Studio look**: gradient, colour, image or blurred-wallpaper backdrops, padding, rounded corners, shadow, the
  camera bubble's place, shape and ring, and 16:9, 9:16, 1:1 and 4:5 frames, drawn by one WebGL2 pass.
- **Auto-zoom**: the cursor is found in the video itself and each group of clicks gets an eased zoom you can move,
  aim or delete, with a scale, a response and **cursor follow**, drawn as a curve on the timeline; the drawn cursor
  glides, rings its clicks and hides while it rests
  ([ADR 0007](docs/adr/0007-masked-template-tracker-and-synthetic-fixtures.md)).
- **Timeline**: split, trim, cut, speed up (0.5× to 4×), zoom by hand, undo and redo, and **Cut quiet parts**, which
  cuts every still and silent stretch of two seconds or more in one step
  ([ADR 0009](docs/adr/0009-quiet-parts-from-motion-and-loudness.md)).
- **Smart Blur**: blur or pixelate a box that follows the content as it scrolls, and **Watermark redact** for a
  corner over the whole video
  ([ADR 0008](docs/adr/0008-tracked-blur-regions-and-json-presets.md)).
- **Export** MP4 (H.264 or AV1 + AAC), WebM (VP9 + Opus) or GIF, 720p to 4K at 24, 30 or 60 fps, with progress and
  cancel, encoded by the hardware through WebCodecs in a worker.
- **Presets**: seven looks built in (YouTube, LinkedIn, X, Shorts, Instagram, README GIF, Clean); save your own and share it as JSON checked
  against a [published schema](public/schemas/preset-v1.json).
- **Private and offline**: no account, no upload, no cookies, no analytics; install it as an app and it records
  without a connection ([docs/privacy.md](docs/privacy.md)).

## How it compares

Facts from the products' own sites, checked on 2026-12-15; prices change.

|                        | FrameCraft          | Screen Studio            | Cap                                  | Loom                  |
| ---------------------- | ------------------- | ------------------------ | ------------------------------------ | --------------------- |
| Runs on                | any desktop browser | macOS only               | desktop app (macOS, Windows, Linux)  | a hosted service      |
| Price                  | free                | from $9 a month (yearly) | free tier; $29 a year or $12 a month | free tier; paid plans |
| License                | MIT                 | proprietary              | AGPLv3                               | proprietary           |
| Limits of the free use | none                | no free use              | 25 shared links a month, 5 min each  | 25 videos, 5 min each |

FrameCraft finds the cursor in the pixels, because a web page cannot read the mouse over other apps
([ADR 0002](docs/adr/0002-track-the-cursor-from-the-video.md)): it tracks the standard arrow; other shapes (a text
caret, a hand) stay as recorded.

## About

FrameCraft (repository: `browser-screen-recorder`) is a local-first, open-source screen recorder and studio that
runs in the browser. The video, every edit and every export stay on your machine: there is no account and no server,
only static files ([ADR 0001](docs/adr/0001-browser-only-vue-app.md)).

- **Local-first**: recordings live in the browser's private file storage (OPFS); nothing is sent anywhere, and every
  end-to-end test fails on a request to another host.
- **What you see is what you export**: the preview and the export draw each frame with the same compositor.
- **Cross-platform**: Windows, macOS, Linux and ChromeOS, in any current desktop browser; no install. On a phone the
  studio has its own layout (bottom tabs and sheets) to edit and export imported videos: phone browsers cannot
  capture the screen.

## Tech stack

|         |                                                                                        |
| ------- | -------------------------------------------------------------------------------------- |
| Stack   | Vue 3.5, TypeScript 6 (strict), Vite 8, Pinia, Vue Router                              |
| UI      | Tailwind CSS 4, shadcn-vue (reka-ui), Geist and Geist Mono (self-hosted), Lucide icons |
| Media   | WebCodecs and Mediabunny (encode, decode, mux), WebGL2 shaders, gifenc, MediaRecorder  |
| Data    | Origin Private File System (media), IndexedDB through Dexie (metadata), Zod schemas    |
| Offline | vite-plugin-pwa (Workbox): installable, precached, update on the user's word           |
| Tests   | Vitest, Playwright (Chromium with fake devices, Firefox, WebKit), axe-core WCAG 2.2 AA |
| Hosting | Firebase Hosting (static), GitHub Actions with a keyless Google login                  |

Code, comments, commits and `docs/` are in English; so is the UI.

## Quick start

Open **[framecraft.damreboot.pl](https://framecraft.damreboot.pl)** in Chrome or Edge on a computer, or run it:

```bash
git clone https://github.com/DamTchorzewski/browser-screen-recorder && cd browser-screen-recorder
pnpm install
pnpm dev            # http://localhost:5173
```

Requirements: Node 22 (`.nvmrc`), pnpm 11 (`packageManager`). Recording needs a desktop browser; Chrome and Edge do
everything, Firefox and Safari record and export without the sound of the screen.

## Scripts

| Command                | What it does                                                                 |
| ---------------------- | ---------------------------------------------------------------------------- |
| `pnpm dev`             | dev server                                                                   |
| `pnpm build`           | typecheck, production build to `dist/` with `version.json`, size budget      |
| `pnpm preview`         | serves `dist/` with the production headers on port 4181                      |
| `pnpm check`           | format, lint, typecheck, unit tests                                          |
| `pnpm test`            | unit tests (Vitest)                                                          |
| `pnpm test:e2e`        | end-to-end tests (Playwright: desktop, mobile, Firefox, WebKit; both themes) |
| `pnpm changelog`       | regenerates `CHANGELOG.md` from the commits (git-cliff)                      |
| `pnpm deploy:firebase` | builds, deploys to Firebase Hosting, runs `pnpm health`                      |
| `pnpm health`          | read-only check of the live demo (version, headers, caching, PWA, TLS)       |
| `pnpm presets:schema`  | rewrites `public/schemas/preset-v1.json` from the Zod schema                 |
| `pnpm readme:shots`    | the README screenshots, from the real app                                    |
| `pnpm readme:showcase` | the animated README showcase (needs ffmpeg)                                  |

## Configuration

The app reads no environment variable. The deploy and health scripts read `SITE_URL` and `FIREBASE_PROJECT`; see
[.env.example](.env.example) and [docs/deployment.md](docs/deployment.md). There is no deploy key: GitHub Actions
signs in to Google with Workload Identity Federation.

## Structure

```
src/
  app/          ★ routes, the shell, the update prompt
  features/     ★ recorder, editor (timeline, inspector, Auto-zoom, Smart Blur, quiet cuts), export, presets, projects
  engine/       framework-free: compositor (WebGL2), timeline model, analysis workers, codec, storage
  components/   shared UI; ui/ = shadcn-vue
  stores/       Pinia stores
  db/           Dexie schema
  styles/       ★ main.css: tokens for light and dark
public/         icons, the preset JSON Schema, theme-init.js
tests/e2e/      Playwright specs
scripts/        build, deploy, health, release, README media
docs/           documentation and ADRs
```

## Branches and workflows

Work happens on `<type>/<topic>` branches merged into `develop` by pull request, and `develop` is released into
`main` (`reops/standards/git.md`, `workflows.md`, `release.md`).

**Departures from the standards (and why)**

- `Permissions-Policy` allows `display-capture`, `camera` and `microphone` for `self`: recording is the product.
- No cookies and no consent banner, so no `cookies.spec.ts`; every e2e test instead fails on a request to another
  host, which proves nothing leaves the browser.
- A service worker: the app must work offline; a new version waits for the user's Reload.
- e2e also on Firefox and WebKit (`browsers.spec.ts`): Chromium is the full target, the others must say what they
  lack.

## Documentation

| File                                    | What it covers                                |
| --------------------------------------- | --------------------------------------------- |
| [plan.md](docs/plan.md)                 | roadmap to `v1.0.0`: scope, milestones, risks |
| [status.md](docs/status.md)             | what works today, per milestone               |
| [architecture.md](docs/architecture.md) | how the app is built                          |
| [adr/](docs/adr/)                       | architecture decision records                 |
| [decisions.md](docs/decisions.md)       | the ADR index and the other decisions         |
| [DESIGN.md](DESIGN.md)                  | the design brief: palette, type, layout       |
| [frontend.md](docs/frontend.md)         | tokens, type, layout rules in the code        |
| [testing.md](docs/testing.md)           | unit and e2e tests                            |
| [deployment.md](docs/deployment.md)     | workflows, releases, hosting, keyless deploy  |
| [privacy.md](docs/privacy.md)           | what is stored and sent (nothing)             |
| [repository.md](docs/repository.md)     | GitHub settings, an owner checklist           |
| [releases/](docs/releases/)             | release notes, one file per version           |
| [CHANGELOG.md](CHANGELOG.md)            | every change, from the commits                |

## Contributing

See [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md). Issues labelled `good first issue` are a good start.

## License

[MIT](LICENSE) © 2026 DamReboot IT Damian Chabracki.

---

<p align="center"><a href="https://damreboot.pl"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/company-dark.svg"><img src="docs/images/damreboot/company-light.svg" alt="damreboot.pl: company website" height="36"></picture></a><a href="https://www.linkedin.com/in/damian-tchorzewski-3b2388275/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/linkedin-dark.svg"><img src="docs/images/damreboot/linkedin-light.svg" alt="LinkedIn: let's connect" height="36"></picture></a><a href="mailto:damianchabracki@gmail.com"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/email-dark.svg"><img src="docs/images/damreboot/email-light.svg" alt="E-mail: write to me" height="36"></picture></a><a href="LICENSE"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/license-dark.svg"><img src="docs/images/damreboot/license-light.svg" alt="MIT License" height="36"></picture></a><a href="https://github.com/DamTchorzewski/browser-screen-recorder/releases"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/version-dark.svg"><img src="docs/images/damreboot/version-light.svg" alt="Latest release v1.0.0" height="36"></picture></a></p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/engineered-dark.svg"><img src="docs/images/damreboot/engineered-light.svg" alt="" height="33" align="middle"></picture> Engineered by <b>Damian Chabracki</b> (DamReboot IT)
</p>
