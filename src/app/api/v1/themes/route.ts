import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk } from "@/lib/api/v1/errors";
import { getCachedEnabledThemes } from "@/lib/theme-server";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const themes = await getCachedEnabledThemes();
    return jsonOk(
      { themes },
      { cacheControl: "public, s-maxage=300, stale-while-revalidate=600" },
    );
  });
}
