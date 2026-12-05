import type { MetadataRoute } from "next";
import { getSiteUrl, isPreviewDeployment } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  if (isPreviewDeployment()) {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: ["/"],
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/en",
          "/events",
          "/en/events",
          "/gallery",
          "/en/gallery",
          "/gallery/albums/",
          "/en/gallery/albums/",
          "/terms",
          "/en/terms",
          "/privacy",
          "/en/privacy",
        ],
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
