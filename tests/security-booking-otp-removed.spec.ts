import { test, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma";
import { resendAccountVerificationOtpService } from "../src/lib/services/auth";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { createSyntheticUser, removeSyntheticUser } from "./helpers/synthetic-user";

assertDevBranchDatabase("Booking OTP removal and isolation test");

test.describe("Booking dead OTP actions removal (IHY-SEC-003)", () => {
  test("unauthenticated booking OTP actions, cross-event deleteMany, and hardcoded OTP secret are removed", () => {
    const actionsSource = readFileSync(
      path.join(process.cwd(), "src/app/actions/bookings.ts"),
      "utf8",
    );
    const serviceSource = readFileSync(
      path.join(process.cwd(), "src/lib/services/bookings.ts"),
      "utf8",
    );
    expect(actionsSource).not.toMatch(/export\s+async\s+function\s+requestBookingOtp\b/);
    expect(actionsSource).not.toMatch(/export\s+async\s+function\s+verifyBookingOtp\b/);
    expect(actionsSource).not.toMatch(/export\s+async\s+function\s+resendBookingOtp\b/);
    expect(actionsSource).not.toContain("ihyaa-secure-production-salt-2026");
    expect(actionsSource).not.toMatch(/deleteMany\([^)]*confirmed:\s*false/);
    expect(serviceSource).not.toMatch(/deleteMany\([^)]*confirmed:\s*false/);
    expect(serviceSource).toContain('from "@/lib/rate-limit"');
  });

  test("requesting account verification OTP never deletes unrelated unconfirmed bookings", async () => {
    const user = await createSyntheticUser("OTP Isolation User");
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: null },
    });
    const email = user.email;
    const event = await prisma.event.create({
      data: {
        slug: `otp-iso-${randomBytes(4).toString("hex")}`,
        titleAr: "فعالية عزل الرمز",
        titleEn: "OTP Isolation Event",
        descriptionAr: "وصف",
        descriptionEn: "Desc",
        date: new Date("2026-12-20T10:00:00.000Z"),
        time: "10:00",
        location: "الرباط",
        posterUrl: "/images/logo.png",
        bookingOpen: true,
      },
    });
    const booking = await prisma.booking.create({
      data: {
        eventId: event.id,
        userId: user.id,
        fullName: "OTP Isolation User",
        email,
        city: "الرباط",
        age: 24,
        confirmed: false,
        status: "PENDING",
      },
    });

    try {
      const res = await resendAccountVerificationOtpService({
        email,
        locale: "en",
        clientIp: "198.51.100.12",
      });
      expect(res.success).toBe(true);

      const stillThere = await prisma.booking.findUnique({
        where: { id: booking.id },
        select: { id: true, status: true },
      });
      expect(stillThere?.id).toBe(booking.id);
      expect(stillThere?.status).toBe("PENDING");
    } finally {
      await prisma.otpVerification.deleteMany({ where: { email } });
      await prisma.booking.deleteMany({ where: { id: booking.id } });
      await prisma.event.deleteMany({ where: { id: event.id } });
      await removeSyntheticUser(user.id);
    }
  });

  test("unauthenticated visitor to booking route is redirected to /login", async ({
    page,
  }) => {
    await page.goto("/book", { waitUntil: "load" });
    await expect(page).toHaveURL(/\/login/);
  });
});
