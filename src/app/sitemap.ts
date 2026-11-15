import type { MetadataRoute } from "next";
import { clientEnv } from "@/lib/env-client";

/** Only the public pages: everything under /dashboard requires an account. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = clientEnv.NEXT_PUBLIC_APP_URL;
  return [
    { url: base, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/sign-up`, changeFrequency: "yearly", priority: 0.6 },
    { url: `${base}/sign-in`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${base}/docs`, changeFrequency: "monthly", priority: 0.3 },
  ];
}
