"use server";

import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { revalidatePath } from "next/cache";

import { isAuditPermissionError, logAuditFailure } from "@/lib/audit-errors";
import { AUDIT_LOG_ACTOR_INCLUDE, buildUserAuditLogWhere, type AuditLogWithActor } from "@/lib/audit-query";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { adminChannel } from "@/lib/chat/realtime/types";
import { publishChange } from "@/lib/realtime/publish";
import {
  deleteOrAnonymizeUserForActor,
  updateUserRoleForActor,
} from "@/lib/services/users";

export interface GetAdminUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
}

export async function getAdminUsers({
  page = 1,
  limit = 10,
  search = "",
  role = "ALL",
}: GetAdminUsersParams = {}) {
  await requirePermission("users:view");

  const safePage = Math.max(1, page);
  const safeLimit = Math.min(100, Math.max(1, limit));
  const skip = (safePage - 1) * safeLimit;

  // Build where query
  const where: Prisma.UserWhereInput = {};

  if (role && role !== "ALL" && Object.values(Role).includes(role as Role)) {
    where.role = role as Role;
  }

  const cleanSearch = search.trim();
  if (cleanSearch) {
    where.OR = [
      { name: { contains: cleanSearch, mode: "insensitive" } },
      { email: { contains: cleanSearch, mode: "insensitive" } },
      { city: { contains: cleanSearch, mode: "insensitive" } },
    ];
  }

  const [users, total, totalUsers, totalAdmins, totalModerators, thirtyDaysActive] =
    await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          image: true,
          role: true,
          city: true,
          age: true,
          locale: true,
          bio: true,
          studyLevel: true,
          institution: true,
          interests: true,
          skills: true,
          languages: true,
          volunteerAreas: true,
          lastLoginAt: true,
          lastActiveAt: true,
          createdAt: true,
          updatedAt: true,
          accounts: {
            select: {
              provider: true,
            },
          },
          _count: {
            select: {
              bookings: true,
              auditLogs: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
      prisma.user.count(),
      prisma.user.count({ where: { role: Role.ADMIN } }),
      prisma.user.count({ where: { role: Role.MODERATOR } }),
      prisma.user.count({
        where: {
          lastActiveAt: {
            gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          },
        },
      }),
    ]);

  const totalPages = Math.max(1, Math.ceil(total / safeLimit));

  return {
    success: true,
    users,
    total,
    page: safePage,
    totalPages,
    stats: {
      totalUsers,
      totalAdmins,
      totalModerators,
      activeLast30Days: thirtyDaysActive,
    },
  };
}

export async function updateUserRole({
  userId,
  newRole,
  reason,
}: {
  userId: string;
  newRole: Role;
  reason?: string;
}) {
  const actor = await requirePermission("users:manage_roles");
  const updated = await updateUserRoleForActor(actor, { userId, newRole, reason });

  revalidatePath("/admin/users");
  await publishChange([adminChannel()], {
    type: "admin.changed",
    area: "users",
    action: "role_updated",
    targetId: userId,
  });
  return { success: true, user: updated };
}

export async function deleteOrAnonymizeUser({
  userId,
  action,
  reason,
}: {
  userId: string;
  action: "delete" | "anonymize";
  reason?: string;
}) {
  const actor = await requirePermission("users:delete");
  await deleteOrAnonymizeUserForActor(actor, { userId, action, reason });

  revalidatePath("/admin/users");
  await publishChange([adminChannel()], {
    type: "admin.changed",
    area: "users",
    action,
    targetId: userId,
  });
  return { success: true };
}

export async function getUserAuditLogs(
  userId: string,
  options: { action?: string; cursor?: string | null } = {},
): Promise<
  | { success: true; logs: AuditLogWithActor[]; nextCursor: string | null }
  | { success: false; kind: "permission" | "server"; digest?: string }
> {
  try {
    await requirePermission("audit:view");

    if (!userId || userId.length > 128) {
      throw new Error("Invalid user activity target.");
    }
    const cursor = options.cursor
      ? z.string().max(64).regex(/^[a-zA-Z0-9_-]+$/).parse(options.cursor)
      : undefined;
    const logs = await prisma.auditLog.findMany({
      where: buildUserAuditLogWhere(userId, options.action),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: 21,
      include: AUDIT_LOG_ACTOR_INCLUDE,
    });

    const hasMore = logs.length > 20;
    const page = hasMore ? logs.slice(0, 20) : logs;
    return {
      success: true,
      logs: page,
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
    };
  } catch (error) {
    if (isAuditPermissionError(error)) return { success: false, kind: "permission" };
    return { success: false, kind: "server", digest: logAuditFailure("user activity query", error) };
  }
}
