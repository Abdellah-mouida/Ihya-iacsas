import { test, expect } from "@playwright/test";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import fs from "fs";
import path from "path";
import { prisma } from "../src/lib/prisma";
import { TERMS_VERSION } from "../src/lib/terms";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("i18n audit test");

function getKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const k of Object.keys(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    const val = obj[k];
    if (typeof val === "object" && val !== null && !Array.isArray(val)) {
      keys.push(...getKeys(val as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

test.describe("i18n Localization Audit & Key Parity", () => {
  const arPath = path.resolve(process.cwd(), "locales/ar.json");
  const enPath = path.resolve(process.cwd(), "locales/en.json");
  const ar = JSON.parse(fs.readFileSync(arPath, "utf8"));
  const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
  const arKeys = new Set(getKeys(ar));
  const enKeys = new Set(getKeys(en));

  test("1. locales/ar.json and locales/en.json have 100% key parity with no missing keys", () => {
    const missingInEn = [...arKeys].filter((k) => !enKeys.has(k));
    const missingInAr = [...enKeys].filter((k) => !arKeys.has(k));

    expect(missingInEn, "Keys in ar.json missing from en.json").toEqual([]);
    expect(missingInAr, "Keys in en.json missing from ar.json").toEqual([]);
  });

  test("2. booking.nextStep translation key is correctly translated and not raw", () => {
    expect(ar.booking?.nextStep).toBe("الخطوة التالية");
    expect(en.booking?.nextStep).toBe("Next Step");
  });

  test("3. All t(...) calls across codebase resolve to valid translation keys in both locales", () => {
    function walk(dir: string): string[] {
      let results: string[] = [];
      const list = fs.readdirSync(dir);
      for (const file of list) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat && stat.isDirectory()) {
          results = results.concat(walk(fullPath));
        } else if (file.endsWith(".tsx") || file.endsWith(".ts")) {
          results.push(fullPath);
        }
      }
      return results;
    }

    const files = walk(path.resolve(process.cwd(), "src"));
    const regex = /\bt\(\s*["'`]([a-zA-Z0-9_.-]+)["'`]/g;
    const missingInAr: Array<{ file: string; key: string }> = [];
    const missingInEn: Array<{ file: string; key: string }> = [];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      let m: RegExpExecArray | null;
      while ((m = regex.exec(content)) !== null) {
        const key = m[1];
        if (!arKeys.has(key)) {
          missingInAr.push({ file: path.relative(process.cwd(), file), key });
        }
        if (!enKeys.has(key)) {
          missingInEn.push({ file: path.relative(process.cwd(), file), key });
        }
      }
    }

    expect(missingInAr, "Code t() keys missing from ar.json").toEqual([]);
    expect(missingInEn, "Code t() keys missing from en.json").toEqual([]);
  });

  test("4. Booking page renders translated submit CTA instead of raw booking keys", async ({
    page,
  }) => {
    const suffix = randomBytes(10).toString("hex");
    const email = `i18n.audit.${suffix}@example.test`;
    const password = `I18nTest-${randomBytes(12).toString("base64url")}!`;
    const eventSlug = `i18n-event-${suffix}`;

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name: "مستخدم تدقيق الترجمة",
        email,
        passwordHash,
        emailVerified: new Date(),
        city: "الرباط",
        age: 24,
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
        onboardingCompletedAt: new Date(),
        sessionVersion: 1,
      },
    });
    const event = await prisma.event.create({
      data: {
        slug: eventSlug,
        titleAr: "فعالية تدقيق الترجمة",
        titleEn: "i18n Audit Event",
        descriptionAr: "وصف اختباري",
        descriptionEn: "Test description",
        date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        time: "18:00",
        location: "الرباط",
        posterUrl: "/images/logo-circle.png",
        capacityType: "OPEN",
        bookingOpen: true,
      },
    });

    try {
      await page.goto(`/login?callbackUrl=${encodeURIComponent(`/book?eventId=${eventSlug}`)}`);
      await expect(page.locator('[data-testid="login-view"]')).toBeVisible({ timeout: 15000 });
      await page.fill('[data-testid="login-email-input"]', email);
      await page.fill('[data-testid="login-password-input"]', password);
      await page.click('[data-testid="login-submit-btn"]');
      await expect(page).toHaveURL(new RegExp(`/book\\?eventId=${eventSlug}`), { timeout: 20000 });

      await expect(page.locator('[data-testid="submit-booking-btn"]')).toBeVisible({ timeout: 15000 });
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(/booking\.[a-zA-Z0-9_]+/);
      await expect(page.locator('[data-testid="submit-booking-btn"]')).toContainText(
        new RegExp(`${ar.booking.submitBookingConfirmed}|${ar.booking.submitBookingPending}|${ar.booking.submitBookingWaitlist}`),
      );
    } finally {
      await prisma.booking.deleteMany({ where: { eventId: event.id } }).catch(() => {});
      await prisma.event.delete({ where: { id: event.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    }
  });
});
