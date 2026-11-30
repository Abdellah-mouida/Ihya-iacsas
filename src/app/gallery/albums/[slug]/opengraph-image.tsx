import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getAlbumBySlug } from "@/lib/services/albums";

export const runtime = "nodejs";
export const alt = "Photo Album — Ihyaa Youth Program";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const buf = await readFile(join(process.cwd(), "public/images/logo-circle.png"));
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function AlbumOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [logoSrc, res] = await Promise.all([
    loadLogoDataUrl(),
    getAlbumBySlug({ slug, includeDrafts: false, limit: 1 }).catch(() => null),
  ]);

  const rawTitle = res?.album.nameEn?.trim() || "";
  const hasArabic = /[\u0600-\u06FF]/.test(rawTitle);
  const title = rawTitle && !hasArabic ? rawTitle : "Photo Album";
  const count = res?.album.photoCount ?? 0;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background:
            "radial-gradient(circle at 20% 80%, #194f32 0%, #0e2c1d 52%, #081610 100%)",
          color: "#faf8f2",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          {logoSrc ? (
            <img
              src={logoSrc}
              width={72}
              height={72}
              alt="Ihyaa"
              style={{ borderRadius: "9999px" }}
            />
          ) : null}
          <span style={{ fontSize: "24px", fontWeight: 700, color: "#d4af37" }}>
            IHYAA GALLERY ALBUM
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ fontSize: "54px", fontWeight: 800, lineHeight: 1.15 }}>
            {title}
          </div>
          <div style={{ fontSize: "28px", color: "#c8dfd0" }}>
            {count > 0 ? `${count} curated community photos` : "Ihyaa Youth Program Gallery"}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(212, 175, 55, 0.35)",
            paddingTop: "20px",
            fontSize: "20px",
            color: "#d4af37",
          }}
        >
          <span>Ihyaa Youth Program Gallery</span>
          <span>/gallery/albums</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
