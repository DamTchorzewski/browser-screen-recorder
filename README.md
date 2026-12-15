<h1 align="center">FrameCraft</h1>

<p align="center">
  Record your screen and get a polished video, with auto-zoom, smart blur and MP4, WebM or GIF export, without
  uploading anything.
</p>

<p align="center">
  <a href="https://github.com/DamTchorzewski/browser-screen-recorder/actions/workflows/deploy.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/DamTchorzewski/browser-screen-recorder/deploy.yml?branch=main&style=flat&label=CI"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat"></a>
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat">
</p>

> **Status:** in development toward `v1.0.0`; see [docs/status.md](docs/status.md). The banner, hero GIF, live demo
> and release badges arrive with the launch (milestone M7 of [docs/plan.md](docs/plan.md)).

## About

FrameCraft is a local-first, open-source screen recorder and studio that runs in the browser. The video, every edit
and every export stay on your machine: there is no account and no server.

- **Local-first**: recordings live in the browser's private file storage; nothing is sent anywhere.
- **Cross-platform**: any current Chromium browser on Windows, macOS or Linux; no install.

## Tech stack

|         |                                                                                        |
| ------- | -------------------------------------------------------------------------------------- |
| Stack   | Vue 3.5, TypeScript 6 (strict), Vite 8, Pinia, Vue Router                              |
| UI      | Tailwind CSS 4, shadcn-vue (reka-ui), Geist and Geist Mono (self-hosted), Lucide icons |
| Data    | Origin Private File System (media), IndexedDB through Dexie (metadata)                 |
| Tests   | Vitest, Playwright with fake media devices, axe-core (WCAG 2.2 AA)                     |
| Hosting | Firebase Hosting (static), GitHub Actions                                              |

Code, comments, commits and `docs/` are in English.

## Quick start

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

Requirements: Node 22 (`.nvmrc`), pnpm 11 (`packageManager`), a Chromium browser on a computer for recording.

## Scripts

| Command                | What it does                                                      |
| ---------------------- | ----------------------------------------------------------------- |
| `pnpm dev`             | dev server                                                        |
| `pnpm build`           | typecheck, production build to `dist/`, size budget               |
| `pnpm preview`         | serves `dist/` with the production headers on port 4181           |
| `pnpm check`           | format, lint, typecheck, unit tests                               |
| `pnpm test`            | unit tests (Vitest)                                               |
| `pnpm test:e2e`        | end-to-end tests (Playwright, desktop and mobile, light and dark) |
| `pnpm changelog`       | regenerates `CHANGELOG.md` from the commits (git-cliff)           |
| `pnpm deploy:firebase` | builds, deploys to Firebase Hosting, runs `pnpm health`           |
| `pnpm health`          | read-only check of the live demo (headers, caching, TLS)          |

## Configuration

The app reads no environment variable. The deploy and health scripts read `SITE_URL` and `FIREBASE_PROJECT`; see
[.env.example](.env.example) and [docs/deployment.md](docs/deployment.md).

## Structure

```
src/
  app/          ★ routes and the shell
  components/   shared UI; ui/ = shadcn-vue
  lib/          pure helpers (format, capabilities, theme)
  stores/       Pinia stores
  styles/       ★ main.css: tokens for light and dark
tests/e2e/      Playwright specs
scripts/        build, deploy, health and release scripts
docs/           documentation and ADRs
```

## Branches and workflows

Work happens on `<type>/<topic>` branches merged into `develop` by pull request, and `develop` is released into
`main` (`reops/standards/git.md`, `workflows.md`). **Departures from the standards (and why):**

- `Permissions-Policy` allows `display-capture`, `camera` and `microphone` for `self`: recording is the product.
- No cookies and no consent banner, so no `cookies.spec.ts`; every e2e test instead fails on a request to another
  host, which proves nothing leaves the browser.
- A service worker (from M7): the app must work offline.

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
| [deployment.md](docs/deployment.md)     | workflows, releases, hosting, variables       |
| [privacy.md](docs/privacy.md)           | what is stored and sent (nothing)             |
| [repository.md](docs/repository.md)     | GitHub settings, an owner checklist           |

## Contributing

See [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 DamReboot IT Damian Chabracki.

---

<p align="center"><a href="https://damreboot.pl"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/company-dark.svg"><img src="docs/images/damreboot/company-light.svg" alt="damreboot.pl: company website" height="36"></picture></a><a href="https://www.linkedin.com/in/damian-tchorzewski-3b2388275/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/linkedin-dark.svg"><img src="docs/images/damreboot/linkedin-light.svg" alt="LinkedIn: let's connect" height="36"></picture></a><a href="mailto:damianchabracki@gmail.com"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/email-dark.svg"><img src="docs/images/damreboot/email-light.svg" alt="E-mail: write to me" height="36"></picture></a></p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/damreboot/engineered-dark.svg"><img src="docs/images/damreboot/engineered-light.svg" alt="" height="33" align="middle"></picture> Engineered by <b>Damian Chabracki</b> (DamReboot IT)
</p>
