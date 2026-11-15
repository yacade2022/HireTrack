import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fail, ok } from "@/lib/result";

const getCurrentUser = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/session", () => ({ getCurrentUser }));
const logError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/logger", () => ({ logger: { error: logError, warn: vi.fn(), info: vi.fn() } }));

const { dataResponse, parseBody, parseId, parseQuery, route, unwrap } = await import("./http");

const USER_ID = "cmabc123def456ghi789jkl0";
const VALID_ID = "cmzyx987wvu654tsr321qpo0";
const bodySchema = z.object({ title: z.string().min(1, "Enter a title.") });

function request(
  method: string,
  {
    body,
    headers = {},
    url = "http://localhost:3000/api/v1/things",
  }: { body?: string; headers?: Record<string, string>; url?: string } = {},
) {
  return new NextRequest(url, {
    method,
    body,
    headers: { host: "localhost:3000", ...headers },
  });
}

function context<P = Record<string, never>>(params?: P) {
  return { params: Promise.resolve((params ?? {}) as P) };
}

/** A route that echoes its parsed body, like POST /applications does. */
const echo = route(async ({ request: req }) => dataResponse(await parseBody(req, bodySchema)));
const json = { "content-type": "application/json" };

beforeEach(() => {
  getCurrentUser.mockReset();
  getCurrentUser.mockResolvedValue({ id: USER_ID });
  logError.mockReset();
});

describe("route()", () => {
  it("answers 401 in the standard error format without a session", async () => {
    getCurrentUser.mockResolvedValue(null);
    const response = await echo(request("POST", { body: "{}", headers: json }), context());
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "UNAUTHORIZED", message: "Authentication required." },
    });
  });

  it("refuses cross-origin writes (CSRF) but allows same-origin and Origin-less clients", async () => {
    const body = JSON.stringify({ title: "Dev" });
    const evil = await echo(
      request("POST", { body, headers: { ...json, origin: "https://evil.example" } }),
      context(),
    );
    expect(evil.status).toBe(403);
    // Sandboxed iframes send "Origin: null".
    const sandboxed = await echo(
      request("POST", { body, headers: { ...json, origin: "null" } }),
      context(),
    );
    expect(sandboxed.status).toBe(403);

    const sameOrigin = await echo(
      request("POST", { body, headers: { ...json, origin: "http://localhost:3000" } }),
      context(),
    );
    expect(sameOrigin.status).toBe(200);
    // curl / server-to-server: no Origin header at all.
    expect((await echo(request("POST", { body, headers: json }), context())).status).toBe(200);
  });

  it("refuses writes the browser marks as cross-site or same-site (sibling subdomain)", async () => {
    const body = JSON.stringify({ title: "Dev" });
    for (const site of ["cross-site", "same-site"]) {
      const response = await echo(
        request("POST", { body, headers: { ...json, "sec-fetch-site": site } }),
        context(),
      );
      expect(response.status).toBe(403);
    }
    const sameOrigin = await echo(
      request("POST", { body, headers: { ...json, "sec-fetch-site": "same-origin" } }),
      context(),
    );
    expect(sameOrigin.status).toBe(200);
  });

  it("does not apply the origin check to reads", async () => {
    const get = route(async () => dataResponse({ ok: true }));
    const response = await get(
      request("GET", { headers: { origin: "https://evil.example" } }),
      context(),
    );
    expect(response.status).toBe(200);
  });

  it("hides unexpected errors behind a generic 500 and logs them", async () => {
    const crash = route(async () => {
      throw new Error('relation "Application" does not exist');
    });
    const response = await crash(request("GET"), context());
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(text).not.toContain("relation");
    expect(JSON.parse(text)).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong." },
    });
    expect(logError).toHaveBeenCalledOnce();
  });

  it("maps service error codes to HTTP statuses", async () => {
    const cases = [
      ["NOT_FOUND", 404],
      ["CONFLICT", 409],
      ["RATE_LIMITED", 429],
      ["SERVICE_UNAVAILABLE", 503],
    ] as const;
    for (const [code, status] of cases) {
      const handler = route(async () => dataResponse(unwrap(fail(code, "Nope."))));
      const response = await handler(request("GET"), context());
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ error: { code, message: "Nope." } });
    }
  });
});

describe("parseBody", () => {
  it.each([
    ["no JSON content type", { "content-type": "text/plain" }, '{"title":"x"}', /Content-Type/],
    ["an empty body", json, "", /not valid JSON/],
    ["malformed JSON", json, "{title: x}", /not valid JSON/],
  ])("rejects %s with a 400", async (_case, headers, body, message) => {
    const response = await echo(request("POST", { body, headers }), context());
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toMatch(message);
  });

  it("rejects bodies over 256 KB, counted in bytes", async () => {
    // 100,000 "é" = 200,000 bytes: fine. 140,000 = 280,000 bytes: too large.
    const small = JSON.stringify({ title: "é".repeat(100_000) });
    const large = JSON.stringify({ title: "é".repeat(140_000) });
    expect((await echo(request("POST", { body: small, headers: json }), context())).status).toBe(
      200,
    );
    const response = await echo(request("POST", { body: large, headers: json }), context());
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toBe("Request body is too large.");
  });

  it("returns field errors as details", async () => {
    const response = await echo(
      request("POST", { body: JSON.stringify({ title: "" }), headers: json }),
      context(),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatchObject({
      code: "VALIDATION_ERROR",
      details: { title: ["Enter a title."] },
    });
  });

  it("accepts a charset in the content type", async () => {
    const response = await echo(
      request("POST", {
        body: JSON.stringify({ title: "Dev" }),
        headers: { "content-type": "application/json; charset=utf-8" },
      }),
      context(),
    );
    expect(await response.json()).toEqual({ data: { title: "Dev" } });
  });
});

describe("parseId and parseQuery", () => {
  it("rejects malformed ids before any database access", async () => {
    const show = route<{ id: string }>(async ({ params }) => dataResponse(parseId(params.id)));
    expect((await show(request("GET"), context({ id: "../../etc" }))).status).toBe(400);
    expect((await show(request("GET"), context({ id: "1 OR 1=1" }))).status).toBe(400);
    expect(await (await show(request("GET"), context({ id: VALID_ID }))).json()).toEqual({
      data: VALID_ID,
    });
  });

  it("ignores empty params and validates the rest", async () => {
    const schema = z.object({ page: z.coerce.number().int().min(1).default(1) });
    const list = route(async ({ request: req }) => dataResponse(parseQuery(req, schema)));
    const url = (search: string) => `http://localhost:3000/api/v1/things${search}`;

    expect(await (await list(request("GET", { url: url("?page=") }), context())).json()).toEqual({
      data: { page: 1 },
    });
    expect((await list(request("GET", { url: url("?page=0") }), context())).status).toBe(400);
  });
});

describe("unwrap", () => {
  it("returns the data of a successful result", () => {
    expect(unwrap(ok(42))).toBe(42);
  });
});
