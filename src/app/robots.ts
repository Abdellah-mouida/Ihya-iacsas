import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/events", "/gallery", "/gallery/albums/", "/terms", "/privacy"],
        disallow: [
          "/admin",
          "/admin/",
          "/api",
          "/api/",
          "/profile",
          "/settings",
          "/chat",
          "/chat/",
          "/messages",
          "/notifications",
          "/onboarding",
          "/book",
          "/events/*/book",
          "/u/",
          "/forgot-password",
          "/verify-email",
          "/change-password",
          "/403",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
