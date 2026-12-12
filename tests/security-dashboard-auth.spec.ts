import { expect, test } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { ForbiddenError, UnauthorizedError } from "../src/lib/permissions";
import { fetchDashboardStatsForActor } from "../src/lib/services/dashboard";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import {
  TEST_ADMIN,
  TEST_MODERATOR,
  TEST_REGULAR_USER,
  ensureTestUser,
  loginAs,
} from "./helpers/admin-auth";

assertDevBranchDatabase("Dashboard authorization and PII minimization tests");

test.describe("IHY-SEC-002: Dashboard booking exposure authorization", () => {
  test.setTimeout(120_000);

  let testEventId = "";
  let testBookingId = "";

  test.beforeAll(async () => {
    await ensureTestUser(TEST_ADMIN);
    await ensureTestUser(TEST_MODERATOR);
    await ensureTestUser(TEST_REGULAR_USER);

    const slug = `sec-dash-${randomBytes(4).toString("hex")}`;
    const event = await prisma.event.create({
      data: {
        slug,
        titleAr: "فعالية اختبار",
        titleEn: "Security Test Event",
        descriptionAr: "وصف",
        descriptionEn: "Desc",
        date: new Date("2026-12-01T10:00:00.000Z"),
        time: "10:00",
        location: "الرباط",
        posterUrl: "/images/logo.png",
        bookingOpen: true,
      },
    });
    testEventId = event.id;

    const booking = await prisma.booking.create({
      data: {
        eventId: event.id,
        fullName: "Secret Attendee",
        email: `secret.attendee.${randomBytes(4).toString("hex")}@example.test`,
        age: 29,
        city: "الرباط",
        motive: "Sensitive private booking motive",
        confirmed: true,
        status: "CONFIRMED",
      },
    });
    testBookingId = booking.id;
  });

  test.afterAll(async () => {
    if (testBookingId) {
      await prisma.booking.deleteMany({ where: { id: testBookingId } });
    }
    if (testEventId) {
      await prisma.event.deleteMany({ where: { id: testEventId } });
    }
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [TEST_ADMIN.email, TEST_MODERATOR.email, TEST_REGULAR_USER.email],
        },
      },
    });
  });

  test("rejects anonymous, USER, and MODERATOR actors while returning only minimal fields to ADMIN", async ({
    request,
  }) => {
    await expect(fetchDashboardStatsForActor(null)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    await expect(
      fetchDashboardStatsForActor({ id: "u-1", role: "USER" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      fetchDashboardStatsForActor({ id: "u-mod", role: "MODERATOR" }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const res = await fetchDashboardStatsForActor({ id: "u-admin", role: "ADMIN" });
    expect(res.stats.totalBookingsCount).toBeGreaterThanOrEqual(1);
    expect(res.recentBookings.length).toBeGreaterThanOrEqual(1);
    const sample = res.recentBookings[0] as Record<string, unknown>;
    expect("age" in sample).toBe(false);
    expect("motive" in sample).toBe(false);
    expect("userId" in sample).toBe(false);
    expect("status" in sample).toBe(false);
    expect("confirmed" in sample).toBe(false);
    expect("approvedById" in sample).toBe(false);
    expect(Object.keys(sample).sort()).toEqual([
      "city",
      "createdAt",
      "email",
      "event",
      "fullName",
      "id",
    ]);

    const anonApi = await request.get("/api/v1/dashboard/stats");
    expect(anonApi.status()).toBe(401);

    const loginApi = async (email: string, password: string) => {
      const loginRes = await request.post("/api/v1/auth/login", {
        data: { email, password },
      });
      expect(loginRes.status()).toBe(200);
      return ((await loginRes.json()) as { accessToken: string }).accessToken;
    };

    const [userToken, modToken, adminToken] = await Promise.all([
      loginApi(TEST_REGULAR_USER.email, TEST_REGULAR_USER.password),
      loginApi(TEST_MODERATOR.email, TEST_MODERATOR.password),
      loginApi(TEST_ADMIN.email, TEST_ADMIN.password),
    ]);

    const [userApi, modApi, adminApi] = await Promise.all([
      request.get("/api/v1/dashboard/stats", {
        headers: { Authorization: `Bearer ${userToken}` },
      }),
      request.get("/api/v1/dashboard/stats", {
        headers: { Authorization: `Bearer ${modToken}` },
      }),
      request.get("/api/v1/dashboard/stats", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
    ]);

    expect(userApi.status()).toBe(403);
    expect(modApi.status()).toBe(403);
    expect(adminApi.status()).toBe(200);
    const adminBody = (await adminApi.json()) as {
      stats: { totalBookingsCount: number };
      recentBookings: Array<Record<string, unknown>>;
    };
    expect(adminBody.stats.totalBookingsCount).toBeGreaterThanOrEqual(1);
    expect(adminBody.recentBookings.length).toBeGreaterThanOrEqual(1);
    expect("motive" in adminBody.recentBookings[0]).toBe(false);
    expect("age" in adminBody.recentBookings[0]).toBe(false);
  });

  test("ADMIN loads /admin overview with recent booking while MODERATOR and USER do not see booking PII", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    const modCtx = await browser.newContext();
    const userCtx = await browser.newContext();

    try {
      const adminPage = await adminCtx.newPage();
      await loginAs(adminPage, TEST_ADMIN, "/admin");
      await expect(adminPage).toHaveURL(/\/admin$/);
      await expect(adminPage.locator("text=Secret Attendee")).toBeVisible({
        timeout: 15_000,
      });

      const modPage = await modCtx.newPage();
      await loginAs(modPage, TEST_MODERATOR, "/admin");
      await expect(modPage).toHaveURL(/\/admin$/);
      await expect(modPage.locator("aside")).toBeVisible({ timeout: 15_000 });
      await expect(modPage.locator("text=Secret Attendee")).toHaveCount(0);

      const userPage = await userCtx.newPage();
      await loginAs(userPage, TEST_REGULAR_USER, "/admin");
      await expect(userPage).toHaveURL(/\/403/);
      await expect(userPage.locator("text=Secret Attendee")).toHaveCount(0);
    } finally {
      await adminCtx.close();
      await modCtx.close();
      await userCtx.close();
    }
  });
});
