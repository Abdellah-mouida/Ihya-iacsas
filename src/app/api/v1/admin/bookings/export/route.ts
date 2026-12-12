import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { listAdminBookingsForActor } from "@/lib/services/bookings";

function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "bookings:export" });
    const url = new URL(request.url);
    const eventId = url.searchParams.get("eventId")?.trim() || undefined;
    const status = url.searchParams.get("status")?.trim() || undefined;

    const { bookings } = await listAdminBookingsForActor(actor, {
      eventId,
      status,
    });

    const header = [
      "id",
      "eventId",
      "eventTitle",
      "fullName",
      "email",
      "city",
      "age",
      "status",
      "confirmed",
      "motive",
      "createdAt",
    ].join(",");

    const lines = bookings.map((b) =>
      [
        b.id,
        b.eventId,
        b.event?.titleEn ?? b.event?.titleAr ?? "",
        b.fullName,
        b.email,
        b.city,
        b.age,
        b.status,
        b.confirmed ? "true" : "false",
        b.motive ?? "",
        b.createdAt.toISOString(),
      ]
        .map(sanitizeCsvCell)
        .join(","),
    );

    const csv = `\uFEFF${[header, ...lines].join("\r\n")}\r\n`;
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="bookings-export.csv"',
        "Cache-Control": "no-store, max-age=0",
      },
    });
  });
}
