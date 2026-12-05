import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app";

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/properties", "/help"],
      disallow: [
        "/api/",
        "/admin",
        "/workspace",
        "/login",
        "/register",
        "/forgot-password",
        "/reset-password",
        "/verify",
        "/my-bookings",
        "/notifications",
        "/my-wishlist",
      ],
    },
    sitemap: new URL("/sitemap.xml", baseUrl).toString(),
  };
}
