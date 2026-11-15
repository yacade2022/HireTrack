import type { MetadataRoute } from "next";

/** Lets users add Postulo to their home screen; opens straight on the board. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Postulo, the AI-powered job application tracker",
    short_name: "Postulo",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#171717",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
