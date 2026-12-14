import { expect, type Page } from "@playwright/test";

/** Every page template of the app. */
export const ROUTES = ["/", "/record", "/presets", "/privacy", "/does-not-exist"] as const;

/** Fails the test on any console error or uncaught exception (CSP violations included). */
export function trackErrors(page: Page): { check: () => void } {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return {
    check: () => {
      expect(errors, "console errors").toEqual([]);
    },
  };
}

/** Fails the test when the page asks any host other than its own (the local-first promise). */
export function blockExternalRequests(page: Page, baseURL: string): { check: () => void } {
  const external: string[] = [];
  const origin = new URL(baseURL).origin;
  void page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(origin) || url.startsWith("data:") || url.startsWith("blob:")) {
      return route.continue();
    }
    external.push(url);
    return route.abort();
  });
  return {
    check: () => {
      expect(external, "requests to other hosts").toEqual([]);
    },
  };
}
