import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "برنامج إحياء الشبابي — Ihyaa Youth Program";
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

export default async function OpenGraphImage() {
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
            "radial-gradient(circle at 18% 18%, #154c2e 0%, #0d2b1d 48%, #091711 100%)",
          color: "#faf8f2",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            {logoSrc ? (
              <img
                src={logoSrc}
                width={84}
                height={84}
                alt="Ihyaa Youth Program"
                style={{ borderRadius: "9999px" }}
              />
            ) : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "26px",
                  fontWeight: 700,
                  color: "#d4af37",
                }}
              >
                IHYAA YOUTH PROGRAM
              </span>
              <span style={{ fontSize: "20px", color: "#d5e4d9" }}>
                Morocco • Community • Growth
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 800,
              lineHeight: 1.15,
              color: "#faf8f2",
            }}
          >
            Ihyaa Youth Program
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#c8dfd0",
              maxWidth: "920px",
            }}
          >
            Educational gatherings, purposeful workshops, and community trips uniting youth across Morocco.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(212, 175, 55, 0.35)",
            paddingTop: "22px",
            fontSize: "20px",
            color: "#d4af37",
          }}
        >
          <span>Ihyaa Youth Program</span>
          <span>ihyaa • events • gallery</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
