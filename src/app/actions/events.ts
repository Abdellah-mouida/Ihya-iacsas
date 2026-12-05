"use server";

import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { PUBLIC_EVENTS_CACHE_TAG } from "@/lib/public-home-data";
import { auth } from "@/auth";
import { deleteImageFromCloudinary, uploadImageToCloudinary } from "@/lib/cloudinary";
import { isEventEnded, isEventRegistrationOpen } from "@/lib/event-time";
import { prisma } from "@/lib/prisma";
import { generateUniqueEventSlug } from "@/lib/slug";
import { requirePermission } from "@/lib/permissions";
import { fetchAdminEventsForActor } from "@/lib/services/events";
import { logActivity } from "@/lib/audit";
import { resolveImageUrl } from "@/lib/content";
import { readImageDimensions } from "@/lib/image-dimensions";
import { safeActionError } from "@/lib/safe-error";
import { eventsChannel } from "@/lib/chat/realtime/types";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { publishChange } from "@/lib/realtime/publish";
import {
  hasValidImageMagicBytes,
  isSafePublicImageUrl,
} from "@/lib/upload-security";

export async function getEvents() {
  try {
    const actor = await requirePermission("events:update");
    const enrichedEvents = await fetchAdminEventsForActor({
      id: actor.id,
      role: actor.role ?? "USER",
    });

    return { success: true, events: enrichedEvents };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "UnauthorizedError" || error.name === "ForbiddenError")
    ) {
      return {
        success: false,
        error: error.name === "UnauthorizedError" ? "Unauthorized" : "Forbidden",
        events: [],
      };
    }
    return {
      success: false,
      error: "Failed to fetch events",
      events: [],
    };
  }
}

export async function getPublicEvents() {
  try {
    const session = await auth();
    const events = await prisma.event.findMany({
      orderBy: { date: "desc" },
      include: {
        bookings: {
          select: {
            id: true,
            status: true,
            confirmed: true,
          },
        },
      },
    });

    const userBookings = session?.user?.id
      ? await prisma.booking.findMany({
          where: { userId: session.user.id },
          select: { eventId: true, status: true },
        })
      : [];
    const bookingStatusByEventId = new Map(
      userBookings.map((booking) => [booking.eventId, booking.status]),
    );

    const enriched = events.map((ev) => {
      const confirmedCount = ev.bookings.filter(
        (b) => b.status === "CONFIRMED" || (b.confirmed && b.status !== "REJECTED"),
      ).length;
      const isLimited = ev.capacityType === "LIMITED";
      const isFull = isLimited && ev.capacity !== null && confirmedCount >= ev.capacity;

      return {
        id: ev.id,
        slug: ev.slug,
        titleAr: ev.titleAr,
        titleEn: ev.titleEn,
        descriptionAr: ev.descriptionAr,
        descriptionEn: ev.descriptionEn,
        date: ev.date,
        time: ev.time,
        location: ev.location,
        posterUrl: resolveImageUrl(ev.posterUrl) ?? ev.posterUrl,
        posterWidth: ev.posterWidth,
        posterHeight: ev.posterHeight,
        isNew: ev.isNew,
        bookingOpen: ev.bookingOpen,
        capacityType: ev.capacityType,
        capacity: ev.capacity,
        confirmedCount,
        isFull,
        userBookingStatus: bookingStatusByEventId.get(ev.id) ?? null,
      };
    });

    // An event is open/active if its date/time has not ended and booking is open
    const openEvents = enriched.filter(
      (e) => !isEventEnded(e.date, e.time) && e.bookingOpen,
    );
    const pastEvents = enriched.filter(
      (e) => isEventEnded(e.date, e.time) || !e.bookingOpen,
    );
    const hasNew = openEvents.length > 0;

    return { success: true, events: enriched, openEvents, pastEvents, hasNew };
  } catch (error) {
    console.error("Error fetching public events:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to fetch events"),
      events: [],
      openEvents: [],
      pastEvents: [],
      hasNew: false,
    };
  }
}

export async function getEventById(id: string) {
  try {
    const event = await prisma.event.findFirst({
      where: {
        OR: [
          { slug: id },
          { id },
        ],
      },
      include: {
        bookings: {
          select: {
            id: true,
            status: true,
            confirmed: true,
          },
        },
      },
    });

    if (!event) {
      return { success: false, error: "Event not found" };
    }

    const confirmedCount = event.bookings.filter(
      (b) => b.status === "CONFIRMED" || (b.confirmed && b.status !== "REJECTED"),
    ).length;
    const isLimited = event.capacityType === "LIMITED";
    const isFull =
      isLimited && event.capacity !== null && confirmedCount >= event.capacity;

    return {
      success: true,
      event: {
        id: event.id,
        slug: event.slug,
        titleAr: event.titleAr,
        titleEn: event.titleEn,
        descriptionAr: event.descriptionAr,
        descriptionEn: event.descriptionEn,
        date: event.date,
        time: event.time,
        location: event.location,
        posterUrl: resolveImageUrl(event.posterUrl),
        posterWidth: event.posterWidth,
        posterHeight: event.posterHeight,
        bookingOpen: event.bookingOpen,
        capacityType: event.capacityType,
        capacity: event.capacity,
        confirmedCount,
        isFull,
        isEnded: isEventEnded(event.date, event.time),
        isRegistrationOpen: isEventRegistrationOpen(
          event.date,
          event.time,
          event.bookingOpen,
        ),
      },
    };
  } catch (error) {
    return {
      success: false,
      error: safeActionError(error, "Failed to fetch event"),
    };
  }
}

export async function createEvent(formData: FormData) {
  const session = await requirePermission("events:create");
  try {
    const titleAr = (formData.get("titleAr") as string)?.trim();
    const titleEn = (formData.get("titleEn") as string)?.trim();
    const descriptionAr = (formData.get("descriptionAr") as string)?.trim() || "";
    const descriptionEn = (formData.get("descriptionEn") as string)?.trim() || "";
    const dateStr = (formData.get("date") as string)?.trim();
    const time = (formData.get("time") as string)?.trim() || "18:00";
    const location = (formData.get("location") as string)?.trim();
    const isNew = formData.get("isNew") === "true" || formData.get("isNew") === "on";
    const bookingOpen = formData.get("bookingOpen") === "true" || formData.get("bookingOpen") === "on";

    const capacityTypeRaw = (formData.get("capacityType") as string)?.trim()?.toUpperCase();
    const capacityType = capacityTypeRaw === "LIMITED" ? "LIMITED" : "OPEN";
    let capacity: number | null = null;
    if (capacityType === "LIMITED") {
      const capParsed = parseInt((formData.get("capacity") as string) || "0", 10);
      if (isNaN(capParsed) || capParsed <= 0) {
        return { success: false, error: "Capacity must be greater than 0 for limited events." };
      }
      capacity = capParsed;
    }

    const file = formData.get("image") as File | null;
    let posterUrl = (formData.get("posterUrl") as string | null)?.trim() || null;
    if (posterUrl && !isSafePublicImageUrl(posterUrl)) {
      return { success: false, error: "Invalid poster URL." };
    }
    let posterMetadata: Awaited<ReturnType<typeof readImageDimensions>> | null = null;

    if (file && file.size > 8 * 1024 * 1024) {
      return { success: false, error: "Image file size exceeds the 8MB limit." };
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (file && file.size > 0 && !allowedTypes.includes(file.type)) {
      return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
    }

    if (file && file.size > 0) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (!hasValidImageMagicBytes(buffer)) {
          return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
        }
        posterMetadata = await readImageDimensions(buffer);
        posterUrl = await uploadImageToCloudinary(buffer, "ihyaa-events");
      } catch (uploadErr) {
        if (!posterUrl) {
          console.error("Error uploading event poster:", uploadErr);
          return { success: false, error: "Event poster upload failed" };
        }
      }
    }

    if (!titleAr || !titleEn || !dateStr || !location) {
      return { success: false, error: "Event Title (Ar & En), Date, and Location are required." };
    }

    if (!posterUrl) {
      posterUrl = "/images/gathering.jpg"; // Default fallback poster
    }
    if (posterUrl === "/images/gathering.jpg") posterMetadata = null;

    const slugRaw = (formData.get("slug") as string)?.trim() || titleEn || titleAr;
    const slug = await generateUniqueEventSlug(slugRaw);

    const event = await prisma.event.create({
      data: {
        slug,
        titleAr,
        titleEn,
        descriptionAr,
        descriptionEn,
        date: new Date(dateStr),
        time,
        location,
        posterUrl,
        ...(posterMetadata
          ? { posterWidth: posterMetadata.imageWidth, posterHeight: posterMetadata.imageHeight }
          : { posterWidth: null, posterHeight: null }),
        isNew,
        bookingOpen,
        capacityType,
        capacity,
      },
    });

    await logActivity({
      actorId: session.id,
      action: "event.create",
      targetType: "event",
      targetId: event.id,
      details: { titleAr: event.titleAr, titleEn: event.titleEn },
    });

    safeRevalidateTag(PUBLIC_EVENTS_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/events");
    safeRevalidatePath("/en/events");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/events");

    void submitPublicUrlsToIndexNow(["/", "/events"]);

    await publishChange([eventsChannel()], {
      type: "events.changed",
      eventId: event.id,
      action: "created",
    });

    return { success: true, event };
  } catch (error) {
    console.error("Error creating event:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to save event to database"),
    };
  }
}

export async function updateEvent(id: string, formData: FormData) {
  const session = await requirePermission("events:update");
  try {
    const titleAr = (formData.get("titleAr") as string)?.trim();
    const titleEn = (formData.get("titleEn") as string)?.trim();
    const descriptionAr = (formData.get("descriptionAr") as string)?.trim() || "";
    const descriptionEn = (formData.get("descriptionEn") as string)?.trim() || "";
    const dateStr = (formData.get("date") as string)?.trim();
    const time = (formData.get("time") as string)?.trim();
    const location = (formData.get("location") as string)?.trim();
    const isNew = formData.get("isNew") === "true" || formData.get("isNew") === "on";
    const bookingOpen = formData.get("bookingOpen") === "true" || formData.get("bookingOpen") === "on";

    const capacityTypeRaw = (formData.get("capacityType") as string)?.trim()?.toUpperCase();
    const capacityType = capacityTypeRaw === "LIMITED" ? "LIMITED" : "OPEN";
    let capacity: number | null = null;
    if (capacityType === "LIMITED") {
      const capParsed = parseInt((formData.get("capacity") as string) || "0", 10);
      if (isNaN(capParsed) || capParsed <= 0) {
        return { success: false, error: "Capacity must be greater than 0 for limited events." };
      }
      capacity = capParsed;
    }

    const file = formData.get("image") as File | null;
    const posterUrl = (formData.get("posterUrl") as string | null)?.trim() || null;
    if (posterUrl && !isSafePublicImageUrl(posterUrl)) {
      return { success: false, error: "Invalid poster URL." };
    }

    if (file && file.size > 8 * 1024 * 1024) {
      return { success: false, error: "Image file size exceeds the 8MB limit." };
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (file && file.size > 0 && !allowedTypes.includes(file.type)) {
      return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
    }

    const dataToUpdate: Record<string, unknown> = {
      titleAr,
      titleEn,
      descriptionAr,
      descriptionEn,
      date: new Date(dateStr),
      time,
      location,
      isNew,
      bookingOpen,
      capacityType,
      capacity,
    };

    // Preserve immutable slug on title or details edit.
    // If the event already has a slug, it remains strictly immutable.
    // Only generate a slug if a legacy record has no slug.
    const existing = await prisma.event.findUnique({
      where: { id },
      select: { slug: true, posterUrl: true },
    });
    if (!existing) {
      return { success: false, error: "Event not found" };
    }
    if (!existing.slug) {
      dataToUpdate.slug = await generateUniqueEventSlug(titleEn || titleAr, id);
    }

    if (file && file.size > 0) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (!hasValidImageMagicBytes(buffer)) {
          return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
        }
        const posterMetadata = await readImageDimensions(buffer);
        dataToUpdate.posterUrl = await uploadImageToCloudinary(buffer, "ihyaa-events");
        dataToUpdate.posterWidth = posterMetadata.imageWidth;
        dataToUpdate.posterHeight = posterMetadata.imageHeight;
      } catch (uploadErr) {
        if (posterUrl) {
          dataToUpdate.posterUrl = posterUrl;
          if (posterUrl !== existing.posterUrl) {
            dataToUpdate.posterWidth = null;
            dataToUpdate.posterHeight = null;
          }
        } else {
          console.error("Error uploading event poster:", uploadErr);
          return {
            success: false,
            error: "Upload failed",
          };
        }
      }
    } else if (posterUrl && posterUrl !== existing.posterUrl) {
      dataToUpdate.posterUrl = posterUrl;
      dataToUpdate.posterWidth = null;
      dataToUpdate.posterHeight = null;
    }

    const event = await prisma.event.update({
      where: { id },
      data: dataToUpdate,
    });

    await logActivity({
      actorId: session.id,
      action: "event.update",
      targetType: "event",
      targetId: event.id,
      details: { titleAr: event.titleAr, titleEn: event.titleEn },
    });

    // Clean up replaced image in Cloudinary if poster was replaced
    if (
      existing.posterUrl &&
      dataToUpdate.posterUrl &&
      existing.posterUrl !== dataToUpdate.posterUrl
    ) {
      deleteImageFromCloudinary(existing.posterUrl).catch((err) => {
        console.warn("[Cloudinary Warning] Cleanup of replaced event poster failed:", err);
      });
    }

    safeRevalidateTag(PUBLIC_EVENTS_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/events");
    safeRevalidatePath("/en/events");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/events");

    void submitPublicUrlsToIndexNow(["/", "/events"]);

    await publishChange([eventsChannel()], {
      type: "events.changed",
      eventId: event.id,
      action: "updated",
    });

    return { success: true, event };
  } catch (error) {
    console.error("Error updating event:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to update event"),
    };
  }
}

export async function toggleEventStatus(id: string, field: "isNew" | "bookingOpen", value: boolean) {
  const session = await requirePermission("events:update");
  try {
    const event = await prisma.event.update({
      where: { id },
      data: { [field]: value },
    });

    await logActivity({
      actorId: session.id,
      action: "event.toggle",
      targetType: "event",
      targetId: event.id,
      details: { field, value },
    });

    safeRevalidateTag(PUBLIC_EVENTS_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/events");
    safeRevalidatePath("/en/events");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/events");

    void submitPublicUrlsToIndexNow(["/", "/events"]);

    await publishChange([eventsChannel()], {
      type: "events.changed",
      eventId: event.id,
      action: "updated",
    });

    return { success: true, event };
  } catch (error) {
    console.error("Error toggling event status:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to toggle event status"),
    };
  }
}

export async function deleteEvent(id: string) {
  const session = await requirePermission("events:delete");
  try {
    // Retrieve posterUrl before deleting DB record to clean up Cloudinary asset
    const existing = await prisma.event.findUnique({
      where: { id },
      select: { posterUrl: true },
    });

    if (existing?.posterUrl) {
      await deleteImageFromCloudinary(existing.posterUrl);
    }

    await prisma.event.delete({
      where: { id },
    });

    await logActivity({
      actorId: session.id,
      action: "event.delete",
      targetType: "event",
      targetId: id,
    });

    safeRevalidateTag(PUBLIC_EVENTS_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/events");
    safeRevalidatePath("/en/events");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/events");

    void submitPublicUrlsToIndexNow(["/", "/events"]);

    await publishChange([eventsChannel()], {
      type: "events.changed",
      eventId: id,
      action: "deleted",
    });

    return { success: true };
  } catch (error) {
    console.error("Error deleting event:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to delete event"),
    };
  }
}
