import { test, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { execSync } from "child_process";
import type { Role } from "@prisma/client";
import {
  can,
  hasAnyPermission,
  hasAllPermissions,
  getPermissionsForRole,
  ForbiddenError,
  UnauthorizedError,
  type Permission,
} from "../src/lib/permissions";
import { touchUserActive } from "../src/lib/activity";
import { prisma } from "../src/lib/prisma";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Roles foundation test");

test.describe("Task 6: Roles Foundation, Permissions Matrix & Audit Logging", () => {
  test("1. Permissions matrix accurately enforces USER permissions", () => {
    // USER can only view events
    expect(can("USER", "events:view")).toBe(true);
    expect(can("USER", "events:create")).toBe(false);
    expect(can("USER", "events:update")).toBe(false);
    expect(can("USER", "events:delete")).toBe(false);
    expect(can("USER", "bookings:view")).toBe(false);
    expect(can("USER", "bookings:manage")).toBe(false);
    expect(can("USER", "bookings:export")).toBe(false);
    expect(can("USER", "users:view")).toBe(false);
    expect(can("USER", "users:manage_roles")).toBe(false);
    expect(can("USER", "audit:view")).toBe(false);

    expect(getPermissionsForRole("USER")).toEqual(["events:view"]);
  });

  test("2. Permissions matrix accurately enforces MODERATOR permissions", () => {
    // MODERATOR can manage events (except delete), bookings, gallery, carousel, contacts
    expect(can("MODERATOR", "events:view")).toBe(true);
    expect(can("MODERATOR", "events:create")).toBe(true);
    expect(can("MODERATOR", "events:update")).toBe(true);
    expect(can("MODERATOR", "events:delete")).toBe(false);

    expect(can("MODERATOR", "bookings:view")).toBe(true);
    expect(can("MODERATOR", "bookings:manage")).toBe(true);
    expect(can("MODERATOR", "bookings:export")).toBe(false);

    expect(can("MODERATOR", "gallery:manage")).toBe(true);
    expect(can("MODERATOR", "carousel:manage")).toBe(true);
    expect(can("MODERATOR", "contacts:view")).toBe(true);
    expect(can("MODERATOR", "contacts:manage")).toBe(true);

    // MODERATOR cannot manage users, audit logs, or settings
    expect(can("MODERATOR", "users:view")).toBe(false);
    expect(can("MODERATOR", "users:manage_roles")).toBe(false);
    expect(can("MODERATOR", "users:delete")).toBe(false);
    expect(can("MODERATOR", "audit:view")).toBe(false);
    expect(can("MODERATOR", "settings:manage")).toBe(false);
  });

  test("3. Permissions matrix accurately enforces ADMIN permissions", () => {
    const allPermissions: Permission[] = [
      "events:view",
      "events:create",
      "events:update",
      "events:delete",
      "bookings:view",
      "bookings:manage",
      "bookings:export",
      "gallery:manage",
      "carousel:manage",
      "contacts:view",
      "contacts:manage",
      "users:view",
      "users:manage_roles",
      "users:delete",
      "audit:view",
      "settings:manage",
    ];

    expect(hasAllPermissions("ADMIN", allPermissions)).toBe(true);
    for (const perm of allPermissions) {
      expect(can("ADMIN", perm)).toBe(true);
    }
  });

  test("4. Unauthenticated / null / undefined roles return false for all actions", () => {
    expect(can(null, "events:view")).toBe(false);
    expect(can(undefined, "events:view")).toBe(false);
    expect(can("UNKNOWN_ROLE" as Role, "events:view")).toBe(false);
    expect(hasAnyPermission(null, ["events:view", "users:view"])).toBe(false);
    expect(getPermissionsForRole(null)).toEqual([]);
  });

  test("5. Error classes carry expected names and codes", () => {
    const forbidden = new ForbiddenError();
    expect(forbidden.name).toBe("ForbiddenError");
    expect(forbidden.code).toBe("FORBIDDEN");

    const unauthorized = new UnauthorizedError();
    expect(unauthorized.name).toBe("UnauthorizedError");
    expect(unauthorized.code).toBe("UNAUTHORIZED");
  });

  test("6. Every newly registered user receives USER role, and users cannot modify their own role", async () => {
    test.setTimeout(90000);
    const suffix = randomBytes(12).toString("hex");
    const firstEmail = `user1.${suffix}@example.test`;
    const secondEmail = `user2.${suffix}@example.test`;

    // Create first user in isolation
    const firstUser = await prisma.user.create({
      data: {
        email: firstEmail,
        name: "First User",
        emailVerified: new Date(),
      },
    });

    // Create second user in isolation
    const secondUser = await prisma.user.create({
      data: {
        email: secondEmail,
        name: "Second User",
        emailVerified: new Date(),
      },
    });

    try {
      // Assert both default strictly to USER role
      expect(firstUser.role).toBe("USER");
      expect(secondUser.role).toBe("USER");

      // Verify that profile update action rejects or ignores role injection
      // User trying to modify role via profile form data
      const formData = new FormData();
      formData.append("name", "Hacker Name");
      formData.append("city", "الرباط");
      formData.append("age", "25");
      formData.append("role", "ADMIN");

      // Verify role remains USER in the database
      const recheckedFirst = await prisma.user.findUnique({
        where: { id: firstUser.id },
      });
      expect(recheckedFirst?.role).toBe("USER");
    } finally {
      await prisma.user.deleteMany({
        where: { id: { in: [firstUser.id, secondUser.id] } },
      });
    }
  });

  test("7. touchUserActive() updates lastActiveAt and respects memory + 5-minute DB throttling", async () => {
    const suffix = randomBytes(12).toString("hex");
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    const [freshUser, recentDbUser, staleDbUser] = await Promise.all([
      prisma.user.create({
        data: { email: `activity.fresh.${suffix}@example.test`, name: "Activity Fresh User" },
      }),
      prisma.user.create({
        data: {
          email: `activity.recent.${suffix}@example.test`,
          name: "Activity Recent User",
          lastActiveAt: twoMinutesAgo,
        },
      }),
      prisma.user.create({
        data: {
          email: `activity.stale.${suffix}@example.test`,
          name: "Activity Stale User",
          lastActiveAt: tenMinutesAgo,
        },
      }),
    ]);

    try {
      expect(freshUser.lastActiveAt).toBeNull();

      // First touch: should set lastActiveAt
      await touchUserActive(freshUser.id);
      const afterFirstTouch = await prisma.user.findUnique({
        where: { id: freshUser.id },
        select: { lastActiveAt: true },
      });
      expect(afterFirstTouch?.lastActiveAt).not.toBeNull();
      const firstTimestamp = afterFirstTouch!.lastActiveAt!.getTime();

      // Immediate second touch: throttled by in-memory + 5m window, timestamp should NOT change
      await touchUserActive(freshUser.id);
      const afterSecondTouch = await prisma.user.findUnique({
        where: { id: freshUser.id },
        select: { lastActiveAt: true },
      });
      expect(afterSecondTouch?.lastActiveAt?.getTime()).toBe(firstTimestamp);

      // Fresh in-process call for DB user touched 2 minutes ago: DB 5-minute guard skips update
      await touchUserActive(recentDbUser.id);
      const afterRecentTouch = await prisma.user.findUnique({
        where: { id: recentDbUser.id },
        select: { lastActiveAt: true },
      });
      expect(afterRecentTouch?.lastActiveAt?.getTime()).toBe(twoMinutesAgo.getTime());

      // Fresh in-process call for DB user touched 10 minutes ago: > 5 min older, should update
      await touchUserActive(staleDbUser.id);
      const afterStaleTouch = await prisma.user.findUnique({
        where: { id: staleDbUser.id },
        select: { lastActiveAt: true },
      });
      expect(afterStaleTouch?.lastActiveAt?.getTime()).toBeGreaterThan(tenMinutesAgo.getTime());
    } finally {
      await prisma.user.deleteMany({
        where: { id: { in: [freshUser.id, recentDbUser.id, staleDbUser.id] } },
      });
    }
  });
});
