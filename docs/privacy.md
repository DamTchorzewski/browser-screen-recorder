# Privacy

What FrameCraft stores and sends, as a checkable promise (`reops/standards/open-source.md`, Privacy). The same text,
shorter, is the in-app page `/privacy`.

- **No telemetry, analytics or crash reporting.** Nothing is on by default, and nothing exists to switch on.
- **No server of ours.** The demo is static files; the app makes no request to any host but its own origin. Every
  e2e test fails if it does (`blockExternalRequests` in `tests/e2e/helpers.ts`), and the CSP allows
  `connect-src 'self'` only.
- **What is stored, in this browser only:** recordings in the Origin Private File System; project metadata, edits and
  presets in IndexedDB; the theme choice in local storage. No cookies.
- **Offline copy:** the service worker keeps the app's own files (code, styles, fonts, icons) in the browser's
  cache so it works without a connection; it caches no recording and sends nothing.
- **Third parties:** none. Fonts are self-hosted.
- **Deleting:** delete a project from the list, or clear the site's data in the browser.
