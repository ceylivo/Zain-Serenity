import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app";
  const now = new Date();

  return [
    { url: new URL("/", baseUrl).toString(), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: new URL("/properties", baseUrl).toString(), lastModified: now, changeFrequency: "daily", priority: 0.9 },
  ];
}
