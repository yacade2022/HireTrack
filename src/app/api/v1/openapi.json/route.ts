import { NextResponse } from "next/server";
import { getOpenApiDocument } from "@/server/api/openapi";

/** GET /api/v1/openapi.json: the OpenAPI 3.1 description of this API (public). */
export function GET() {
  return NextResponse.json(getOpenApiDocument(), {
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
