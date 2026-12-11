import {
  MOROCCAN_CITIES,
  MOROCCAN_PROVINCES,
  MOROCCAN_REGIONS,
} from "@/data/morocco";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk } from "@/lib/api/v1/errors";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    return jsonOk(
      {
        regions: MOROCCAN_REGIONS,
        provinces: MOROCCAN_PROVINCES,
        cities: MOROCCAN_CITIES,
      },
      { cacheControl: "public, s-maxage=3600, stale-while-revalidate=86400" },
    );
  });
}
