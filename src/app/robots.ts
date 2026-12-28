import type { MetadataRoute } from "next";
import { getSiteUrl, isPreviewDeployment } from "@/lib/seo";

const PUBLIC_ALLOW_PATHS = [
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
  "/llms.txt",
  "/llms-full.txt",
];

const PRIVATE_DISALLOW_PATHS = [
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
];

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
        allow: PUBLIC_ALLOW_PATHS,
        disallow: PRIVATE_DISALLOW_PATHS,
      },
      // Official search & AI retrieval crawlers (explicitly allowed for public pages)
      {
        userAgent: [
          "Googlebot",
          "Bingbot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "Claude-SearchBot",
          "Claude-User",
          "PerplexityBot",
          "Perplexity-User",
        ],
        allow: PUBLIC_ALLOW_PATHS,
        disallow: PRIVATE_DISALLOW_PATHS,
      },
      // Model-training crawlers separated from search indexing
      {
        userAgent: ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot"],
        disallow: ["/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
