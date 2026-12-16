import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

interface FirebaseHeaders {
  hosting: { headers: { source: string; headers: { key: string; value: string }[] }[] };
}

/**
 * The security headers of the live demo (firebase.json, the one source), also sent by `vite preview`, so the
 * e2e tests run under the same CSP and Permissions-Policy as production. `upgrade-insecure-requests` is
 * dropped locally: the preview is plain http.
 */
function productionHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync("firebase.json", "utf8")) as FirebaseHeaders;
  const all = config.hosting.headers.find((h) => h.source === "**")?.headers ?? [];
  return Object.fromEntries(
    all
      .filter((h) => h.key !== "Cache-Control")
      .map((h) => [h.key, h.value.replace(/;\s*upgrade-insecure-requests/, "")]),
  );
}

const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    vue(),
    tailwindcss(),
    // Installable and offline (docs/decisions.md): the whole app is precached, recordings live in OPFS anyway.
    VitePWA({
      // UpdatePrompt asks before a new version takes over, so a recording or an export is never reloaded away.
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["favicon.svg", "apple-touch-icon.png", "robots.txt", "schemas/*.json"],
      manifest: {
        name: "FrameCraft",
        short_name: "FrameCraft",
        description:
          "Local-first screen recorder and studio: auto-zoom, smart blur and MP4, WebM or GIF export.",
        lang: "en",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#0D0C11",
        theme_color: "#0D0C11",
        categories: ["productivity", "utilities", "video"],
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,webmanifest,json}"],
        globIgnores: ["version.json"],
        // The codec and analysis chunks are large; the whole app must be there offline.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: "/index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  worker: { format: "es" },
  build: {
    target: "es2023",
    sourcemap: false,
  },
  preview: {
    headers: productionHeaders(),
  },
});
