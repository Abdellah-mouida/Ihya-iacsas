import { z } from "zod";
import { ApiError } from "@/lib/api/v1/errors";
import {
  AUDIT_LOG_ACTOR_INCLUDE,
  buildAdminAuditLogQuery,
  buildUserAuditLogWhere,
} from "@/lib/audit-query";
import { can, ForbiddenError, UnauthorizedError } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export interface AuditActor {
  id: string;
  role: string;
}

const cursorSchema = z
  .string()
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

export async function listAdminAuditLogsForActor(
  actor: AuditActor | null | undefined,
  params?: {
    query?: string;
    action?: string;
    from?: string;
    to?: string;
    cursor?: string | null;
    limit?: number;
  },
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "audit:view")) throw new ForbiddenError();

  const { where } = buildAdminAuditLogQuery({
    query: params?.query,
    action: params?.action,
    from: params?.from,
    to: params?.to,
    cursor: params?.cursor ?? null,
  });

  const limit = Math.min(Math.max(Math.trunc(params?.limit ?? 20), 1), 100);
  const cursor = params?.cursor?.trim() || null;

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    take: limit + 1,
    include: AUDIT_LOG_ACTOR_INCLUDE,
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    logs: page.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}

export async function getUserAuditLogsForActor(
  actor: AuditActor | null | undefined,
  userId: string,
  options?: { action?: string; cursor?: string | null; limit?: number },
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "audit:view")) throw new ForbiddenError();

  if (!userId || userId.length > 128) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid user id");
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!target) {
    throw new ApiError(404, "NOT_FOUND", "User not found");
  }

  const cursor = options?.cursor?.trim()
    ? cursorSchema.parse(options.cursor.trim())
    : undefined;
  const limit = Math.min(Math.max(Math.trunc(options?.limit ?? 20), 1), 100);

  const logs = await prisma.auditLog.findMany({
    where: buildUserAuditLogWhere(userId, options?.action),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    take: limit + 1,
    include: AUDIT_LOG_ACTOR_INCLUDE,
  });

  const hasMore = logs.length > limit;
  const page = hasMore ? logs.slice(0, limit) : logs;
  return {
    logs: page.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}
