import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Events & Gatherings — Ihyaa Youth Program";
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

export default async function EventsOpenGraphImage() {
  const logoSrc = await loadLogoDataUrl();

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
            "radial-gradient(circle at 82% 22%, #1d5738 0%, #0d2b1d 52%, #08150f 100%)",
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
            IHYAA YOUTH PROGRAM
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ fontSize: "58px", fontWeight: 800, lineHeight: 1.15 }}>
            Events &amp; Gatherings
          </div>
          <div style={{ fontSize: "28px", color: "#c8dfd0", maxWidth: "900px" }}>
            Explore upcoming and past youth meetings, workshops, and community retreats across Morocco.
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
          <span>Ihyaa Youth Program — Morocco</span>
          <span>/events</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
