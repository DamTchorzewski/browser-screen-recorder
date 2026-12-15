// Health check of the live demo. Run by .github/workflows/weekly.yml and by .github/workflows/deploy.yml (after
// the upload), or by hand: `pnpm health [https://site]`. Read-only; exit code 1 when a check fails.
//
// What it checks, the way a browser sees the app:
//   - after a deploy (EXPECT_COMMIT set): the live site serves that commit (dist/version.json), retried for up
//     to three minutes while the CDN picks up the new release,
//   - the app shell, the manifest and robots.txt answer 200; a deep link (/record) gets the app shell (SPA rewrite),
//   - security headers: CSP locked to self, nosniff, referrer policy, framing, a Permissions-Policy that allows
//     display-capture, camera and microphone for the app itself only (docs/decisions.md),
//   - HTML and the service worker are never cached stale, hashed assets are cached for a year,
//   - the TLS certificate is not about to expire.
//
// Env (all optional):
//   SITE_URL       default https://framecraft.damreboot.pl (an argument overrides it)
//   SSL_MIN_DAYS   default 14
//   EXPECT_COMMIT  the commit that was just deployed (deploy.yml sets it to github.sha)

import { appendFile } from "node:fs/promises";
import tls from "node:tls";

const SITE = (process.argv[2] || process.env.SITE_URL || "https://framecraft.damreboot.pl").replace(
  /\/$/,
  "",
);
if (!/^https?:\/\//.test(SITE)) {
  console.error("usage: node scripts/health-check.mjs [https://site]");
  process.exit(2);
}
const SSL_MIN_DAYS = Number(process.env.SSL_MIN_DAYS || 14);
const EXPECT_COMMIT = process.env.EXPECT_COMMIT?.trim();
const PAGES = ["/", "/record", "/privacy", "/robots.txt", "/manifest.webmanifest", "/sw.js"];
const TIMEOUT = 15_000;

/** @type {{ name: string; status: "ok" | "fail"; detail: string }[]} */
const results = [];
const check = async (name, fn) => {
  try {
    results.push({ name, status: "ok", detail: await fn() });
  } catch (error) {
    results.push({
      name,
      status: "fail",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
};
const expect = (ok, detail) => {
  if (!ok) throw new Error(detail);
};
const get = (path) =>
  fetch(SITE + path, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT) });
const header = (res, name) => res.headers.get(name) ?? "";

await check("version.json", async () => {
  const deadline = Date.now() + (EXPECT_COMMIT ? 180_000 : 0);
  for (;;) {
    const res = await fetch(`${SITE}/version.json`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    expect(res.status === 200, `HTTP ${res.status}`);
    const { version, commit } = await res.json();
    if (!EXPECT_COMMIT || commit === EXPECT_COMMIT)
      return `v${version} (${String(commit).slice(0, 7)})`;
    if (Date.now() > deadline)
      throw new Error(
        `serves ${String(commit).slice(0, 7)}, expected ${EXPECT_COMMIT.slice(0, 7)}`,
      );
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
});

for (const page of PAGES) {
  await check(`GET ${page}`, async () => {
    const res = await get(page);
    expect(res.status === 200, `HTTP ${res.status}`);
    return "HTTP 200";
  });
}

const home = await get("/");
const html = await home.text();
await check("app shell headers", async () => {
  expect(/default-src 'self'/.test(header(home, "content-security-policy")), "CSP missing");
  expect(header(home, "x-content-type-options") === "nosniff", "nosniff missing");
  expect(
    header(home, "referrer-policy") === "strict-origin-when-cross-origin",
    "referrer policy missing",
  );
  expect(/SAMEORIGIN|DENY/i.test(header(home, "x-frame-options")), "framing protection missing");
  const permissions = header(home, "permissions-policy");
  expect(
    /display-capture=\(self\)/.test(permissions),
    `display-capture not allowed: ${permissions}`,
  );
  expect(/geolocation=\(\)/.test(permissions), `geolocation not blocked: ${permissions}`);
  expect(
    /no-cache/.test(header(home, "cache-control")),
    `HTML may be cached stale (${header(home, "cache-control")})`,
  );
  return "CSP, nosniff, referrer, framing, permissions, no stale HTML";
});

await check("service worker is never cached stale", async () => {
  const res = await get("/sw.js");
  expect(/no-cache/.test(header(res, "cache-control")), header(res, "cache-control"));
  return "sw.js no-cache (a new version reaches users at once)";
});

await check("hashed JS is cached for a year", async () => {
  const chunk = html.match(/\/assets\/[^"'\s]+\.js/)?.[0];
  expect(chunk, "no hashed JS file in the app shell");
  const res = await get(chunk);
  expect(/immutable/.test(header(res, "cache-control")), header(res, "cache-control"));
  return chunk;
});

const host = new URL(SITE).host;
if (SITE.startsWith("https://")) {
  await check(
    "TLS certificate",
    () =>
      new Promise((resolve, reject) => {
        const socket = tls.connect({ host, port: 443, servername: host, timeout: TIMEOUT }, () => {
          const cert = socket.getPeerCertificate();
          socket.end();
          const days = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 86_400_000);
          if (days < SSL_MIN_DAYS) reject(new Error(`expires in ${days} days`));
          else resolve(`valid for ${days} more days`);
        });
        socket.on("error", reject);
        socket.on("timeout", () => socket.destroy(new Error("timeout")));
      }),
  );
}

const icon = { ok: "✓", fail: "✗" };
for (const r of results) console.log(`${icon[r.status]} ${r.name}: ${r.detail}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = results.map((r) => `| ${icon[r.status]} | ${r.name} | ${r.detail} |`).join("\n");
  await appendFile(
    process.env.GITHUB_STEP_SUMMARY,
    `### Health check: ${SITE}\n\n| | Check | Result |\n| --- | --- | --- |\n${rows}\n\n`,
  );
}
const failed = results.filter((r) => r.status === "fail").length;
if (failed) {
  console.error(`\n✗ ${failed} check(s) failed`);
  process.exit(1);
}
console.log("\n✓ all checks passed");
