import { ApiReference } from "@scalar/nextjs-api-reference";

/**
 * GET /docs: interactive API reference (Scalar), rendered from the generated OpenAPI document.
 * "Try it" requests run in the visitor's browser with their session cookie, so a signed-in
 * user can call the API straight from the docs.
 */
export const GET = ApiReference({
  url: "/api/v1/openapi.json",
  pageTitle: "HireTrack API reference",
});
