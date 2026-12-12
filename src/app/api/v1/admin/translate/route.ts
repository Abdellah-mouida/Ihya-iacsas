import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { checkRateLimit } from "@/lib/rate-limit";

const translateSchema = z
  .object({
    text: z.string().trim().min(2).max(500),
    from: z.enum(["ar", "en"]),
    to: z.enum(["ar", "en"]),
  })
  .refine((v) => v.from !== v.to, "Source and target languages must differ");

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "gallery:manage" });

    const rl = await checkRateLimit(`translate:${actor.id}`, 30, 300);
    if (!rl.allowed) {
      throw new ApiError(429, "RATE_LIMITED", "Too many translation requests", {
        headers: { "Retry-After": String(rl.retryAfter ?? 300) },
      });
    }

    const body = await parseJsonBody(request, translateSchema);
    const langpair = `${body.from}|${body.to}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      body.text,
    )}&langpair=${langpair}`;

    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new ApiError(502, "TRANSLATE_UNAVAILABLE", "Translation service error");
    }

    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };
    const translated = data?.responseData?.translatedText;
    if (data?.responseStatus !== 200 || !translated) {
      throw new ApiError(502, "TRANSLATE_FAILED", "Translation failed");
    }

    return jsonOk({ translation: translated });
  });
}
