import "server-only";
import {
  OpenApiGeneratorV31,
  OpenAPIRegistry,
  type RouteConfig,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  analysisDtoSchema,
  applicationDetailDtoSchema,
  applicationDtoSchema,
  companyDtoSchema,
  dataOf,
  errorResponseSchema,
  noteDtoSchema,
  pageOf,
  statsDtoSchema,
} from "@/schemas/api";
import {
  applicationInputSchema,
  applicationPatchSchema,
  idSchema,
  listApplicationsQuerySchema,
  moveApplicationBodySchema,
  noteBodySchema,
} from "@/schemas/application";
import {
  companyInputSchema,
  companyPatchSchema,
  listCompaniesQuerySchema,
} from "@/schemas/company";
import { statsQuerySchema } from "@/schemas/stats";

/*
 * The OpenAPI document is built from the very Zod schemas the route handlers validate with
 * and the DTO schemas the mappers are typed against: documentation and behaviour share one
 * source, so they cannot drift apart.
 */

const SESSION_COOKIE = "cookieAuth";
const json = <T extends z.ZodType>(schema: T) => ({ content: { "application/json": { schema } } });
const idParams = z.object({ id: idSchema.meta({ description: "Resource id (cuid)." }) });

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 429 | 503;
const ERROR_DESCRIPTIONS: Record<ErrorStatus, string> = {
  400: "Invalid request (malformed JSON, failed validation, bad id).",
  401: "Not authenticated.",
  403: "Cross-origin write refused.",
  404: "Not found, or not owned by the current user.",
  409: "Conflict with the current state.",
  429: "Rate limit reached (AI analyses: 10 per user per 24 hours).",
  503: "A dependency (AI provider, rate limiter, job queue) is unavailable or not configured.",
};

function errors(...statuses: ErrorStatus[]): RouteConfig["responses"] {
  return Object.fromEntries(
    statuses.map((status) => [
      status,
      { description: ERROR_DESCRIPTIONS[status], ...json(errorResponseSchema) },
    ]),
  );
}

function buildRegistry(): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();

  registry.registerComponent("securitySchemes", SESSION_COOKIE, {
    type: "apiKey",
    in: "cookie",
    name: "authjs.session-token",
    description:
      "Session cookie set by signing in on the website. The cookie is named " +
      "`__Secure-authjs.session-token` over HTTPS.",
  });

  const path = (config: RouteConfig) =>
    registry.registerPath({ security: [{ [SESSION_COOKIE]: [] }], ...config });

  // ── Applications ──
  path({
    method: "get",
    path: "/applications",
    tags: ["Applications"],
    summary: "List applications",
    description: "Paginated. Supports search, filters and sorting.",
    request: { query: listApplicationsQuerySchema },
    responses: {
      200: { description: "A page of applications.", ...json(pageOf(applicationDtoSchema)) },
      ...errors(400, 401),
    },
  });
  path({
    method: "post",
    path: "/applications",
    tags: ["Applications"],
    summary: "Create an application",
    description:
      "Only `jobTitle` and `companyName` are required. The company is matched by name " +
      "(case-insensitive) and created if it does not exist yet.",
    request: { body: { required: true, ...json(applicationInputSchema) } },
    responses: {
      201: { description: "Created.", ...json(dataOf(applicationDetailDtoSchema)) },
      ...errors(400, 401, 403),
    },
  });
  path({
    method: "get",
    path: "/applications/{id}",
    tags: ["Applications"],
    summary: "Get an application",
    description: "Includes its notes and status history.",
    request: { params: idParams },
    responses: {
      200: { description: "The application.", ...json(dataOf(applicationDetailDtoSchema)) },
      ...errors(400, 401, 404),
    },
  });
  path({
    method: "patch",
    path: "/applications/{id}",
    tags: ["Applications"],
    summary: "Update an application",
    description:
      "Partial update: only the fields sent are changed. Changing `status` adds an entry to " +
      "the status history and moves the card to the end of its new column. Entering " +
      "APPLIED schedules a follow-up reminder; leaving it cancels the pending one.",
    request: { params: idParams, body: { required: true, ...json(applicationPatchSchema) } },
    responses: {
      200: { description: "Updated.", ...json(dataOf(applicationDetailDtoSchema)) },
      ...errors(400, 401, 403, 404),
    },
  });
  path({
    method: "delete",
    path: "/applications/{id}",
    tags: ["Applications"],
    summary: "Delete an application",
    description: "Also deletes its notes, status history, analyses and reminders.",
    request: { params: idParams },
    responses: { 204: { description: "Deleted." }, ...errors(400, 401, 403, 404) },
  });
  path({
    method: "post",
    path: "/applications/{id}/move",
    tags: ["Applications"],
    summary: "Move an application on the board",
    description:
      "Places the application at `toIndex` in the `toStatus` column. Moving to another " +
      "column is a status change and is recorded in the history.",
    request: { params: idParams, body: { required: true, ...json(moveApplicationBodySchema) } },
    responses: {
      200: { description: "Moved.", ...json(dataOf(applicationDetailDtoSchema)) },
      ...errors(400, 401, 403, 404),
    },
  });

  // ── AI analysis ──
  path({
    method: "get",
    path: "/applications/{id}/analysis",
    tags: ["AI analysis"],
    summary: "Get the latest AI analysis of an application",
    description: "`data` is null when the application has never been analyzed.",
    request: { params: idParams },
    responses: {
      200: { description: "The latest analysis.", ...json(dataOf(analysisDtoSchema.nullable())) },
      ...errors(400, 401, 404),
    },
  });
  path({
    method: "post",
    path: "/applications/{id}/analysis",
    tags: ["AI analysis"],
    summary: "Start an AI analysis",
    description:
      "Compares the job description with the user's resume (both required) and writes a " +
      "cover letter. Runs in the background: the response is a PENDING analysis; poll the " +
      "GET endpoint until its status is DONE or FAILED.",
    request: { params: idParams },
    responses: {
      202: { description: "Accepted and queued.", ...json(dataOf(analysisDtoSchema)) },
      ...errors(400, 401, 403, 404, 409, 429, 503),
    },
  });

  // ── Notes ──
  path({
    method: "get",
    path: "/applications/{id}/notes",
    tags: ["Notes"],
    summary: "List the notes of an application",
    request: { params: idParams },
    responses: {
      200: { description: "Notes, newest first.", ...json(dataOf(z.array(noteDtoSchema))) },
      ...errors(400, 401, 404),
    },
  });
  path({
    method: "post",
    path: "/applications/{id}/notes",
    tags: ["Notes"],
    summary: "Add a note to an application",
    request: { params: idParams, body: { required: true, ...json(noteBodySchema) } },
    responses: {
      201: { description: "Created.", ...json(dataOf(noteDtoSchema)) },
      ...errors(400, 401, 403, 404),
    },
  });
  path({
    method: "delete",
    path: "/notes/{id}",
    tags: ["Notes"],
    summary: "Delete a note",
    request: { params: idParams },
    responses: { 204: { description: "Deleted." }, ...errors(400, 401, 403, 404) },
  });

  // ── Companies ──
  path({
    method: "get",
    path: "/companies",
    tags: ["Companies"],
    summary: "List companies",
    request: { query: listCompaniesQuerySchema },
    responses: {
      200: { description: "A page of companies.", ...json(pageOf(companyDtoSchema)) },
      ...errors(400, 401),
    },
  });
  path({
    method: "post",
    path: "/companies",
    tags: ["Companies"],
    summary: "Create a company",
    request: { body: { required: true, ...json(companyInputSchema) } },
    responses: {
      201: { description: "Created.", ...json(dataOf(companyDtoSchema)) },
      ...errors(400, 401, 403, 409),
    },
  });
  path({
    method: "get",
    path: "/companies/{id}",
    tags: ["Companies"],
    summary: "Get a company",
    request: { params: idParams },
    responses: {
      200: { description: "The company.", ...json(dataOf(companyDtoSchema)) },
      ...errors(400, 401, 404),
    },
  });
  path({
    method: "patch",
    path: "/companies/{id}",
    tags: ["Companies"],
    summary: "Update a company",
    request: { params: idParams, body: { required: true, ...json(companyPatchSchema) } },
    responses: {
      200: { description: "Updated.", ...json(dataOf(companyDtoSchema)) },
      ...errors(400, 401, 403, 404, 409),
    },
  });
  path({
    method: "delete",
    path: "/companies/{id}",
    tags: ["Companies"],
    summary: "Delete a company",
    description: "Refused with 409 while the company still has applications.",
    request: { params: idParams },
    responses: { 204: { description: "Deleted." }, ...errors(400, 401, 403, 404, 409) },
  });

  // ── Statistics ──
  path({
    method: "get",
    path: "/stats",
    tags: ["Statistics"],
    summary: "Job search statistics",
    description:
      "Totals, response / interview / offer rates, time to first response, funnel, " +
      "current status breakdown and applications sent per week, over a period. " +
      "Applications are included by the date they were sent (or created, while on the wishlist).",
    request: { query: statsQuerySchema },
    responses: {
      200: { description: "Statistics for the period.", ...json(dataOf(statsDtoSchema)) },
      ...errors(400, 401),
    },
  });

  return registry;
}

export type OpenApiDocument = ReturnType<OpenApiGeneratorV31["generateDocument"]>;

let cached: OpenApiDocument | undefined;

/** Built once per server process: the schemas cannot change at runtime. */
export function getOpenApiDocument(): OpenApiDocument {
  cached ??= new OpenApiGeneratorV31(buildRegistry().definitions).generateDocument({
    openapi: "3.1.0",
    info: {
      title: "HireTrack API",
      version: "1.0.0",
      description:
        "REST API of HireTrack, the job application tracker. Every endpoint requires an " +
        "authenticated session and only ever exposes the current user's own data. " +
        "Errors always have the shape `{ error: { code, message, details? } }`.",
    },
    servers: [{ url: "/api/v1" }],
  });
  return cached;
}
