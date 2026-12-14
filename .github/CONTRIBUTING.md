# Contributing to FrameCraft

Thanks for helping. FrameCraft is a Vue 3 + TypeScript app that runs fully in the browser; this page is the short
version, the details are linked.

## Set up

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

Requirements: Node 22 (`.nvmrc`), pnpm 11 (`packageManager` in `package.json`), a Chromium browser for recording.

## The checks

Run them before you push; CI runs the same ones.

```bash
pnpm check          # format, lint, typecheck, unit tests
pnpm test:e2e       # Playwright: smoke, accessibility (light and dark), recording with fake devices
```

The first e2e run needs a browser: `pnpm exec playwright install chromium`.

## Branches, commits and pull requests

- Branch from `develop` as `<type>/<topic>` (`feat/crop-tool`, `fix/gif-palette`); pull requests target `develop`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org) (`feat(editor): add split at playhead`);
  the `commit-msg` hook checks them.
- Fill in the pull request template: what changed, why, what you checked.
- A bug fix comes with the test that would have caught it.

## Where things are

[docs/architecture.md](../docs/architecture.md) explains the layout of `src/` and the render pipeline;
[docs/adr/](../docs/adr/) records why it is built this way. Look for issues labelled `good first issue`.

## Conduct

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
