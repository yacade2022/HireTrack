import { test as base } from "@playwright/test";

/**
 * Every test appears to come from its own client IP. The sign-in/sign-up rate limits are
 * per IP, and the whole suite signs up dozens of accounts from localhost: without this, a
 * second local run within the hour would hit the limit. (This works because the app trusts
 * x-real-ip, as it must behind Vercel or a reverse proxy, which overwrite it.)
 */
export const test = base.extend<{ clientIp: string }>({
  clientIp: [
    async ({ page }, use) => {
      const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}-${Date.now()}`;
      await page.setExtraHTTPHeaders({ "x-real-ip": ip });
      await use(ip);
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
