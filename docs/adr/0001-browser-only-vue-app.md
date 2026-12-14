# Build FrameCraft as a browser-only Vue 3 app with no server

Status: accepted
Date: 2026-12-14

## Context

FrameCraft records the screen and turns it into a polished video. Its promise is local-first: no account, nothing
uploaded, works offline. It has to run on Windows, macOS and Linux without an install, and be easy for outside
contributors to build. The owner's other products use TypeScript, Vue or React, Vite and Tailwind.

## Decision

- A static single-page app with **Vue 3.5** (Composition API, `<script setup>`, strict TypeScript), **Vite 8**,
  **Pinia** for state, **Vue Router** with HTML5 history, **Tailwind CSS 4** and **shadcn-vue** (reka-ui) components
  restyled with the FrameCraft tokens.
- **No backend.** Media lives in the Origin Private File System, metadata in IndexedDB through Dexie. The demo is
  static files on Firebase Hosting, chosen over GitHub Pages because the app needs response headers (CSP,
  `Permissions-Policy` for `display-capture`).
- The video work (compositor, timeline model, analysis, codecs) lives in `src/engine/` as framework-free TypeScript,
  so it can be unit-tested and moved into workers without Vue.
- Chromium is the full target in `v1.0`; other browsers get feature detection and a clear message.

## Consequences

- Hosting costs nothing and there is no data to protect on a server; privacy is checkable (an e2e test fails on any
  request to another host).
- Everything heavy (encoding, analysis) runs on the user's machine: performance work matters and goes to workers.
- Storage is limited by the browser's quota; the project list shows the usage.

## Alternatives considered

- **Electron or Tauri desktop app**: real cursor positions and system audio everywhere, but an install, code signing
  per platform and an update channel; a later wrapper stays possible because the engine is framework-free.
- **React**: equally capable; Vue was chosen to round out the portfolio (the other products use React, Angular, .NET
  and Java) and for its compact single-file components.
- **A server for rendering (ffmpeg)**: breaks the local-first promise and costs money per minute exported.
