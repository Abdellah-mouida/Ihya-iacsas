import type { PrismaClient } from "@prisma/client";
import { isVerifiedGoogleProfile } from "./session-sync";

type UserDbClient = Pick<PrismaClient, "user">;

export function isVerifiedGoogleLinkProfile(
  profile: unknown,
  userEmail?: string | null,
): boolean {
  if (!profile || typeof profile !== "object") return false;
  const record = profile as {
    email_verified?: unknown;
    emailVerified?: unknown;
    email?: unknown;
  };

  if ("email_verified" in record && record.email_verified !== undefined) {
    return isVerifiedGoogleProfile(profile, userEmail);
  }

  if (!(record.emailVerified instanceof Date)) return false;
  if (Number.isNaN(record.emailVerified.getTime())) return false;

  if (
    typeof record.email === "string" &&
    record.email.trim() &&
    typeof userEmail === "string" &&
    userEmail.trim()
  ) {
    return record.email.trim().toLowerCase() === userEmail.trim().toLowerCase();
  }

  return true;
}

export async function ensureGoogleUserVerified(
  db: UserDbClient,
  params: {
    userId?: string | null;
    provider?: string | null;
    profile: unknown;
    userEmail?: string | null;
    existingEmailVerified?: Date | null;
  },
): Promise<Date | null> {
  if (params.provider !== "google" || !params.userId) return null;
  if (params.existingEmailVerified instanceof Date) {
    return params.existingEmailVerified;
  }
  if (!isVerifiedGoogleLinkProfile(params.profile, params.userEmail)) {
    return null;
  }

  const now = new Date();
  const updated = await db.user.updateMany({
    where: { id: params.userId, emailVerified: null },
    data: { emailVerified: now },
  });

  if (updated.count > 0) return now;

  const current = await db.user.findUnique({
    where: { id: params.userId },
    select: { emailVerified: true },
  });
  return current?.emailVerified ?? null;
}

export async function backfillGoogleVerifiedUsers(
  db: UserDbClient,
  options?: { userIds?: string[] },
): Promise<{ updatedCount: number }> {
  const result = await db.user.updateMany({
    where: {
      emailVerified: null,
      accounts: { some: { provider: "google" } },
      ...(options?.userIds?.length ? { id: { in: options.userIds } } : {}),
    },
    data: { emailVerified: new Date() },
  });
  return { updatedCount: result.count };
}
