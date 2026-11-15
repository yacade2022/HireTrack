import type { MetadataRoute } from "next";
import { clientEnv } from "@/lib/env-client";

/** Public pages are indexable; the app itself and the API are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/"] },
    sitemap: `${clientEnv.NEXT_PUBLIC_APP_URL}/sitemap.xml`,
  };
}
