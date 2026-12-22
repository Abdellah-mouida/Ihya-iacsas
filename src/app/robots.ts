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
          "/about",
          "/en/about",
          "/activities",
          "/en/activities",
          "/activities/",
          "/en/activities/",
          "/events",
          "/en/events",
          "/gallery",
          "/en/gallery",
          "/gallery/albums/",
          "/en/gallery/albums/",
          "/branches",
          "/en/branches",
          "/branches/",
          "/en/branches/",
          "/contact",
          "/en/contact",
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
          "/search",
          "/en/search",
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
          "/login",
          "/signup",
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
