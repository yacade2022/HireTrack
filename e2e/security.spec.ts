import type { APIRequestContext, Browser, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { clearSession, PASSWORD, signUp, uniqueEmail } from "./helpers";

/*
 * Security checks against the running app: access control between two real accounts,
 * CSRF, XSS rendering, headers, cookies, brute-force protection and the Inngest endpoint.
 */

const JSON_HEADERS = { "content-type": "application/json" };

/** A second, independent signed-in browser (its own cookies). */
async function otherUser(browser: Browser): Promise<{ page: Page; api: APIRequestContext }> {
  const context = await browser.newContext({
    extraHTTPHeaders: { "x-real-ip": `198.51.100.${Math.floor(Math.random() * 250) + 1}` },
  });
  const page = await context.newPage();
  await signUp(page);
  return { page, api: context.request };
}

test("one user can never read or change another user's data (IDOR)", async ({ page, browser }) => {
  await signUp(page);
  const api = page.request;

  // Owner's data, created through the API.
  const created = await api.post("/api/v1/applications", {
    headers: JSON_HEADERS,
    data: { jobTitle: "Secret role", companyName: "Owner Corp", status: "APPLIED" },
  });
  expect(created.status()).toBe(201);
  const application = (await created.json()).data as { id: string; company: { id: string } };
  const note = (
    await (
      await api.post(`/api/v1/applications/${application.id}/notes`, {
        headers: JSON_HEADERS,
        data: { content: "Private note" },
      })
    ).json()
  ).data as { id: string };
  const companyId = application.company.id;

  const intruder = await otherUser(browser);
  const attempts: Array<[string, Promise<{ status(): number }>]> = [
    ["GET application", intruder.api.get(`/api/v1/applications/${application.id}`)],
    [
      "PATCH application",
      intruder.api.patch(`/api/v1/applications/${application.id}`, {
        headers: JSON_HEADERS,
        data: { jobTitle: "Hacked" },
      }),
    ],
    [
      "move application",
      intruder.api.post(`/api/v1/applications/${application.id}/move`, {
        headers: JSON_HEADERS,
        data: { toStatus: "OFFER", toIndex: 0 },
      }),
    ],
    ["GET notes", intruder.api.get(`/api/v1/applications/${application.id}/notes`)],
    [
      "POST note",
      intruder.api.post(`/api/v1/applications/${application.id}/notes`, {
        headers: JSON_HEADERS,
        data: { content: "Injected" },
      }),
    ],
    ["GET analysis", intruder.api.get(`/api/v1/applications/${application.id}/analysis`)],
    ["POST analysis", intruder.api.post(`/api/v1/applications/${application.id}/analysis`)],
    ["DELETE note", intruder.api.delete(`/api/v1/notes/${note.id}`)],
    ["GET company", intruder.api.get(`/api/v1/companies/${companyId}`)],
    [
      "PATCH company",
      intruder.api.patch(`/api/v1/companies/${companyId}`, {
        headers: JSON_HEADERS,
        data: { name: "Hacked" },
      }),
    ],
    ["DELETE company", intruder.api.delete(`/api/v1/companies/${companyId}`)],
    ["DELETE application", intruder.api.delete(`/api/v1/applications/${application.id}`)],
  ];
  for (const [label, attempt] of attempts) {
    // 404, never 403: the response must not even confirm that the id exists. (The AI POST
    // may answer 503 first when no API key is configured: still no access.)
    expect([404, 503], label).toContain((await attempt).status());
  }

  // Lists are scoped too, and the detail page is a 404 page.
  const list = await (await intruder.api.get("/api/v1/applications")).json();
  expect(list.meta.total).toBe(0);
  await intruder.page.goto(`/dashboard/applications/${application.id}`);
  await expect(intruder.page.getByText("Application not found")).toBeVisible();
  await expect(intruder.page.getByText("Secret role")).toHaveCount(0);

  // Nothing changed for the owner.
  const after = (await (await api.get(`/api/v1/applications/${application.id}`)).json()).data;
  expect(after).toMatchObject({ jobTitle: "Secret role", status: "APPLIED" });
  expect(after.notes).toHaveLength(1);
  expect(after.company.name).toBe("Owner Corp");
});

test("the API requires a session and refuses cross-site writes (CSRF)", async ({ page }) => {
  const anonymous = await page.request.get("/api/v1/applications");
  expect(anonymous.status()).toBe(401);
  expect(await anonymous.json()).toEqual({
    error: { code: "UNAUTHORIZED", message: "Authentication required." },
  });

  await signUp(page);
  const forged = await page.request.post("/api/v1/applications", {
    headers: { ...JSON_HEADERS, origin: "https://evil.example", "sec-fetch-site": "cross-site" },
    data: { jobTitle: "Forged", companyName: "Evil" },
  });
  expect(forged.status()).toBe(403);
  // A classic HTML form can only send form encodings, which the API refuses.
  const formPost = await page.request.post("/api/v1/applications", {
    form: { jobTitle: "Forged", companyName: "Evil" },
  });
  expect(formPost.status()).toBe(400);
  expect((await (await page.request.get("/api/v1/applications")).json()).meta.total).toBe(0);
});

test("user content is rendered as text, never executed (XSS)", async ({ page }) => {
  await signUp(page);
  const payload = `<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>`;
  const created = await page.request.post("/api/v1/applications", {
    headers: JSON_HEADERS,
    data: { jobTitle: payload, companyName: payload, jobDescription: payload },
  });
  const { id } = (await created.json()).data as { id: string };
  await page.request.post(`/api/v1/applications/${id}/notes`, {
    headers: JSON_HEADERS,
    data: { content: payload },
  });
  // A javascript: URL is refused, so it can never become a clickable link.
  const jsUrl = await page.request.patch(`/api/v1/applications/${id}`, {
    headers: JSON_HEADERS,
    data: { jobUrl: "javascript:alert(1)" },
  });
  expect(jsUrl.status()).toBe(400);

  await page.goto("/dashboard");
  await expect(page.getByText(payload).first()).toBeVisible();
  await page.goto(`/dashboard/applications/${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(payload);
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined();
  expect(await page.locator("main img[src='x']").count()).toBe(0);
});

test("pages send a nonce-based CSP and the security headers, and nothing violates it", async ({
  page,
}) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content.Security.Policy/i.test(message.text())) violations.push(message.text());
  });

  const response = await page.goto("/");
  const headers = response?.headers() ?? {};
  const csp = headers["content-security-policy"] ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  expect(headers["strict-transport-security"]).toContain("max-age=63072000");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();

  // Every script on the page carries this response's nonce, and each response gets a new one.
  const scripts = await page
    .locator("script")
    .evaluateAll((elements) => elements.map((element) => (element as HTMLScriptElement).nonce));
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.every((value) => value === nonce)).toBe(true);
  const second = (await page.request.get("/")).headers()["content-security-policy"];
  expect(second).not.toContain(`'nonce-${nonce}'`);

  // The app still works under the policy: hydrated pages, theme script, dashboard.
  await signUp(page);
  await page.goto("/dashboard/stats");
  await expect(page.getByRole("heading", { name: "Statistics" })).toBeVisible();
  await page.goto("/sign-in");
  expect(violations).toEqual([]);

  // JSON responses get a lockdown policy.
  const apiHeaders = (await page.request.get("/api/v1/openapi.json")).headers();
  expect(apiHeaders["content-security-policy"]).toBe("default-src 'none'; frame-ancestors 'none'");
});

test("the session cookie is HttpOnly and SameSite=Lax", async ({ page }) => {
  await signUp(page);
  const session = (await page.context().cookies()).find((cookie) =>
    cookie.name.endsWith("authjs.session-token"),
  );
  expect(session).toBeDefined();
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  // Not readable from JavaScript (e.g. by an injected script).
  expect(await page.evaluate(() => document.cookie)).not.toContain("session-token");
});

test("repeated sign-in attempts are rate limited, with the same answer for any email", async ({
  page,
}) => {
  const email = await signUp(page); // signing up signs in: 1 of the 10 attempts per email
  await clearSession(page);
  await page.goto("/sign-in");

  /** Submits the form and waits for the server action's answer (not a stale message). */
  async function attempt(address: string, password: string) {
    await page.getByLabel("Email").fill(address);
    await page.getByLabel("Password").fill(password);
    const answered = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && !!response.request().headers()["next-action"],
    );
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await answered;
  }

  const invalid = page.getByText("Invalid email or password.");
  const limited = page.getByText(
    /^Too many sign-in attempts\. Please try again in \d+ minutes?\.$/,
  );

  for (let i = 0; i < 9; i += 1) {
    await attempt(email, `wrong-password-${i}`);
    await expect(invalid).toBeVisible();
  }
  // 11th attempt on this email: refused, even with the right password, and not signed in.
  await attempt(email, PASSWORD);
  await expect(limited).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);

  // An unknown email gets exactly the same treatment (no account enumeration).
  const unknown = uniqueEmail();
  for (let i = 0; i < 10; i += 1) {
    await attempt(unknown, "whatever-123");
    await expect(invalid).toBeVisible();
  }
  await attempt(unknown, "whatever-123");
  await expect(limited).toBeVisible();
});

test("the Inngest endpoint refuses unsigned or forged calls", async ({ request }) => {
  const call = (signature?: string) =>
    request.post("/api/inngest?fnId=hiretrack-send-follow-up-digest&stepId=step", {
      headers: { ...JSON_HEADERS, ...(signature ? { "x-inngest-signature": signature } : {}) },
      data: {
        event: { name: "reminders/digest.requested", data: { userId: "cmabc123def456ghi789jkl0" } },
        events: [],
        steps: {},
        ctx: { run_id: "forged", attempt: 0 },
      },
    });

  const introspection = await request.get("/api/inngest");
  const mode = (await introspection.json().catch(() => ({}))) as { mode?: string };
  test.skip(mode.mode === "dev", "Inngest runs in dev mode here (no signatures to check)");

  for (const response of [await call(), await call(`t=${Math.floor(Date.now() / 1000)}&s=00ff`)]) {
    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(600);
    expect(await response.text()).not.toMatch(/at .*\.(js|ts):\d+/); // no stack trace
  }
});
