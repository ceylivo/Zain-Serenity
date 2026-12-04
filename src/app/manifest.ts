import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Zain Serenity — Hospitality Platform",
    short_name: "Zain Serenity",
    description: "Discover stays and manage hospitality operations in one connected workspace.",
    start_url: "/",
    prefer_related_applications: false,
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f6f7fb",
    theme_color: "#5b5ce2",
    categories: ["travel", "business", "productivity"],
    shortcuts: [
      { name: "Explore stays", short_name: "Explore", url: "/properties", icons: [{ src: "/brand/pwa-icon.svg", sizes: "any" }] },
      { name: "Our story", short_name: "About", url: "/about", icons: [{ src: "/brand/pwa-icon.svg", sizes: "any" }] },
    ],
    icons: [
      { src: "/brand/pwa-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/brand/pwa-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
