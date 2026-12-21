import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk } from "@/lib/api/v1/errors";
import { searchPublicSite, type SearchCategory } from "@/lib/search";

const VALID_CATEGORIES = new Set<string>([
  "all",
  "event",
  "activity",
  "branch",
  "album",
  "page",
]);

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const rawCategory = (url.searchParams.get("category") ?? "all").trim().toLowerCase();
    const category = (VALID_CATEGORIES.has(rawCategory) ? rawCategory : "all") as
      | SearchCategory
      | "all";
    const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "20", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(40, Math.max(1, rawLimit)) : 20;

    const result = await searchPublicSite({ query: q, category, limit });
    return jsonOk(result, { cacheControl: "no-store" });
  });
}
