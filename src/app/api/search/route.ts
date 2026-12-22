import { NextRequest, NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/rate-limit";
import { extractClientIpFromHeaders } from "@/lib/request-ip";
import { searchPublicSite, type SearchCategory } from "@/lib/search";

const VALID_CATEGORIES = new Set<string>([
  "all",
  "event",
  "activity",
  "branch",
  "album",
  "page",
]);

export async function GET(request: NextRequest) {
  const ip = extractClientIpFromHeaders(request.headers).slice(0, 64);
  const rate = await checkRateLimit(`public-search:${ip}`, 60, 60);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a moment." },
      { status: 429 },
    );
  }

  const { searchParams } = request.nextUrl;
  const q = (searchParams.get("q") ?? "").trim().slice(0, 120);
  const rawCategory = (searchParams.get("category") ?? "all").trim().toLowerCase();
  const category = (VALID_CATEGORIES.has(rawCategory) ? rawCategory : "all") as
    | SearchCategory
    | "all";
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "20", 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(40, Math.max(1, rawLimit)) : 20;

  const data = await searchPublicSite({ query: q, category, limit });
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
