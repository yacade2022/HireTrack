import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import { type ReactNode } from "react";
import { Providers } from "@/components/providers";
import { clientEnv } from "@/lib/env-client";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const TITLE = "Postulo, the AI-powered job application tracker";
const DESCRIPTION =
  "Track every job application on a Kanban board, get an AI match score and tailored cover letter for each posting, and never forget a follow-up.";

// The Open Graph image comes from app/opengraph-image.tsx (file convention, added automatically).
export const metadata: Metadata = {
  metadataBase: new URL(clientEnv.NEXT_PUBLIC_APP_URL),
  applicationName: "Postulo",
  title: { default: TITLE, template: "%s · Postulo" },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Postulo",
    locale: "en_US",
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Set by the middleware (CSP). Reading a header makes every page render per request, which a
  // nonce requires anyway: a page cached at build time would carry a stale nonce.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    // next-themes sets the class on <html> before hydration, hence suppressHydrationWarning.
    // Font variables go on <html>, where the base styles apply `font-sans` (globals.css).
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body className="antialiased">
        <Providers nonce={nonce}>{children}</Providers>
      </body>
    </html>
  );
}
