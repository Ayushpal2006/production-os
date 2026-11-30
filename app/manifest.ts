import type { MetadataRoute } from "next";

/** Lets phones and laptops install the studio as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TSB Studio", short_name: "TSB Studio", description: "Video production tracker for The Skilled Brains",
    start_url: "/", display: "standalone", background_color: "#faf6ec", theme_color: "#012816",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
