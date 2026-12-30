import { expect, test } from "@playwright/test";
import sharp from "sharp";

test.describe("19-T4: Ihyaa site icons and web manifest", () => {
  test.describe.configure({ timeout: 60_000 });

  test("rendered head links point to Ihyaa icons & manifest, and all icon + manifest assets return 200", async ({
    page,
    request,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const headLinks = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>("head link"));
      return links
        .filter((l) => {
          const rel = (l.getAttribute("rel") || "").toLowerCase();
          return rel.includes("icon") || rel === "manifest";
        })
        .map((l) => ({
          rel: l.getAttribute("rel"),
          href: l.getAttribute("href"),
          sizes: l.getAttribute("sizes"),
          type: l.getAttribute("type"),
        }));
    });

    const hrefs = headLinks.map((l) => l.href || "");
    expect(hrefs.some((h) => h.includes("/favicon.ico"))).toBe(true);
    expect(hrefs.some((h) => h.includes("/icon.png"))).toBe(true);
    expect(hrefs.some((h) => h.includes("/apple-icon.png"))).toBe(true);
    expect(hrefs.some((h) => h.includes("/manifest.webmanifest"))).toBe(true);

    for (const h of hrefs) {
      expect(h.toLowerCase()).not.toContain("vercel");
      expect(h.toLowerCase()).not.toContain("next.svg");
    }

    for (const assetUrl of [
      "/favicon.ico",
      "/icon.png",
      "/apple-icon.png",
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-maskable-192.png",
      "/icons/icon-maskable-512.png",
    ]) {
      const res = await request.get(assetUrl);
      expect(res.status(), assetUrl).toBe(200);
      const body = await res.body();
      expect(body.byteLength, assetUrl).toBeGreaterThan(200);

      if (assetUrl.endsWith(".png") && !assetUrl.includes("maskable")) {
        const { data, info } = await sharp(body)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        expect(info.width, assetUrl).toBe(info.height);
        const cornerAlphas = [
          data[3],
          data[(info.width - 1) * info.channels + 3],
          data[(info.height - 1) * info.width * info.channels + 3],
          data[((info.height - 1) * info.width + (info.width - 1)) * info.channels + 3],
        ];
        expect(cornerAlphas, `${assetUrl} corners must be transparent`).toEqual([0, 0, 0, 0]);
      }
    }

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      name: string;
      short_name: string;
      display: string;
      theme_color: string;
      background_color: string;
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
    };

    expect(manifest.name).toBe("برنامج إحياء الشبابي | Ihyaa Youth Program");
    expect(manifest.short_name).toBe("إحياء | Ihyaa");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBeTruthy();
    expect(manifest.background_color).toBeTruthy();
    expect(manifest.icons.some((i) => i.sizes === "192x192" && i.purpose !== "maskable")).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === "512x512" && i.purpose !== "maskable")).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === "192x192" && i.purpose === "maskable")).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
  });
});
