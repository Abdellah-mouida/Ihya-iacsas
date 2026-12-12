import { Prisma, type PushPlatform } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const MAX_PUSH_DEVICES_PER_USER = 10;

export const EXPO_PUSH_TOKEN_REGEX =
  /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9._-]{6,220}\]$/;

export const registerPushTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(10)
    .max(255)
    .regex(EXPO_PUSH_TOKEN_REGEX, "Invalid Expo push token format"),
  platform: z.enum(["ANDROID", "IOS"]),
  deviceId: z.string().trim().min(1).max(128).optional().nullable(),
  appVersion: z.string().trim().min(1).max(32).optional().nullable(),
  locale: z.enum(["ar", "en"]).optional().nullable(),
});

export const deletePushTokenSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(10)
      .max(255)
      .regex(EXPO_PUSH_TOKEN_REGEX, "Invalid Expo push token format")
      .optional(),
    deviceId: z.string().trim().min(1).max(128).optional(),
  })
  .refine((v) => Boolean(v.token || v.deviceId), {
    message: "Either token or deviceId is required",
  });

export interface PushDeviceDTO {
  id: string;
  platform: PushPlatform;
  deviceId: string | null;
  appVersion: string | null;
  locale: string | null;
  lastSeenAt: string;
  createdAt: string;
}

export async function registerPushDevice(params: {
  userId: string;
  apiSessionId: string;
  token: string;
  platform: PushPlatform;
  deviceId?: string | null;
  appVersion?: string | null;
  locale?: string | null;
}): Promise<PushDeviceDTO> {
  const now = new Date();
  const cleanDeviceId = params.deviceId?.trim() || null;
  const cleanAppVersion = params.appVersion?.trim() || null;
  const cleanLocale = params.locale?.trim() || null;

  const row = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${params.userId}))`,
    );

    const upserted = await tx.pushDevice.upsert({
      where: { token: params.token },
      create: {
        userId: params.userId,
        token: params.token,
        platform: params.platform,
        deviceId: cleanDeviceId,
        appVersion: cleanAppVersion,
        locale: cleanLocale,
        apiSessionId: params.apiSessionId,
        lastSeenAt: now,
        disabledAt: null,
      },
      update: {
        userId: params.userId,
        platform: params.platform,
        deviceId: cleanDeviceId,
        appVersion: cleanAppVersion,
        locale: cleanLocale,
        apiSessionId: params.apiSessionId,
        lastSeenAt: now,
        disabledAt: null,
      },
    });

    const userDevices = await tx.pushDevice.findMany({
      where: { userId: params.userId },
      orderBy: [{ lastSeenAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });

    if (userDevices.length > MAX_PUSH_DEVICES_PER_USER) {
      const toDrop = userDevices
        .slice(MAX_PUSH_DEVICES_PER_USER)
        .map((d) => d.id)
        .filter((id) => id !== upserted.id);
      if (toDrop.length > 0) {
        await tx.pushDevice.deleteMany({
          where: { id: { in: toDrop }, userId: params.userId },
        });
      }
    }

    return upserted;
  });

  return {
    id: row.id,
    platform: row.platform,
    deviceId: row.deviceId,
    appVersion: row.appVersion,
    locale: row.locale,
    lastSeenAt: row.lastSeenAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function unregisterPushDevice(params: {
  userId: string;
  token?: string;
  deviceId?: string;
}): Promise<void> {
  const where: Prisma.PushDeviceWhereInput = {
    userId: params.userId,
    ...(params.token ? { token: params.token } : {}),
    ...(params.deviceId ? { deviceId: params.deviceId } : {}),
  };
  await prisma.pushDevice.deleteMany({ where });
}
