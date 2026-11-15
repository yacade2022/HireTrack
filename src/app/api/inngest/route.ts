import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { functions } from "@/inngest";

/**
 * Endpoint Inngest calls to run our functions. Requests are authenticated by the SDK with
 * INNGEST_SIGNING_KEY (HMAC signature), so it needs no session check of its own.
 */
export const { GET, POST, PUT } = serve({ client: inngest, functions });

// A Claude call can take a minute or more. Each step runs in one request, so the function
// needs room (300 s is the Vercel maximum with Fluid compute, on every plan).
export const maxDuration = 300;
