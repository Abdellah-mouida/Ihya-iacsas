import { test, expect, Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { TERMS_VERSION } from "../src/lib/terms";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Auth profile & settings test");

const TEST_PASSWORD = `Test-${randomBytes(18).toString("base64url")}!`;
const TEST_NEW_PASSWORD = `New-${randomBytes(18).toString("base64url")}!`;

async function loginAsUser(page: Page, email: string, pass: string = TEST_PASSWORD, callbackUrl = "/profile") {
  await prisma.rateLimit.deleteMany({
    where: { key: `auth_login:${email.toLowerCase()}` },
  }).catch(() => {});
  await page.goto(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  await expect(page.locator('[data-testid="login-view"]')).toBeVisible({ timeout: 15000 });
  await page.fill('[data-testid="login-email-input"]', email);
  await page.fill('[data-testid="login-password-input"]', pass);
  await page.click('[data-testid="login-submit-btn"]');
  await expect(page).not.toHaveURL(/\/login(\?.*)?$/, { timeout: 20000 });
}

test.describe("Profile (/profile) & Settings (/settings) Feature Suite", () => {
  test.setTimeout(60000);
  const suffix = randomBytes(12).toString("hex");
  const testEmail = `account.tester.${suffix}@example.test`;
  const incompleteEmail = `incomplete.tester.${suffix}@example.test`;
  let userId = "";
  let testEventId = "";

  test.beforeAll(async () => {
    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

    // 1. Create a fully onboarded user
    const user = await prisma.user.create({
      data: {
        name: "خالد التازي",
        email: testEmail.toLowerCase(),
        passwordHash,
        emailVerified: new Date(),
        city: "فاس",
        age: 25,
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
        onboardingCompletedAt: new Date(),
        sessionVersion: 1,
      },
    });
    userId = user.id;

    // 2. Create a user who hasn't completed onboarding
    await prisma.user.create({
      data: {
        name: "عمر غير مكتمل",
        email: incompleteEmail.toLowerCase(),
        passwordHash,
        emailVerified: new Date(),
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
        onboardingCompletedAt: null,
        sessionVersion: 1,
      },
    });

    // 3. Create a dedicated future test event for bookings
    const event = await prisma.event.create({
      data: {
        slug: `account-test-event-${suffix}`,
        titleAr: "مجلس إحياء التجريبي",
        titleEn: "Ihyaa Test Council",
        descriptionAr: "وصف الفعالية التجريبية",
        descriptionEn: "Test event description",
        date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        time: "18:00",
        location: "الرباط",
        posterUrl: "/images/event-poster.jpg",
        capacityType: "LIMITED",
        capacity: 50,
        bookingOpen: true,
      },
    });
    testEventId = event.id;

    // 4. Create a booking for the onboarded user
    await prisma.booking.create({
      data: {
        eventId: testEventId,
        userId: user.id,
        fullName: user.name || "خالد التازي",
        email: user.email!,
        city: user.city || "فاس",
        age: user.age || 25,
        confirmed: true,
        status: "CONFIRMED",
      },
    });
  });

  test.beforeEach(async () => {
    const emails = [testEmail, incompleteEmail];
    await prisma.rateLimit.deleteMany({
      where: {
        key: {
          in: emails.flatMap((email) => [`auth_login:${email}`, `forgot_email_${email}`]),
        },
      },
    }).catch(() => {});
  });

  test.afterAll(async () => {
    await prisma.booking.deleteMany({
      where: {
        OR: [{ email: testEmail }, { email: incompleteEmail }],
      },
    }).catch(() => {});
    await prisma.rateLimit.deleteMany({
      where: {
        key: {
          in: [testEmail, incompleteEmail].flatMap((email) => [`auth_login:${email}`, `forgot_email_${email}`]),
        },
      },
    }).catch(() => {});
    await prisma.user.deleteMany({
      where: {
        OR: [{ email: testEmail }, { email: incompleteEmail }],
      },
    }).catch(() => {});
    if (testEventId) {
      await prisma.event.delete({ where: { id: testEventId } }).catch(() => {});
    }
  });

  test("1. Unauthenticated visit to legacy /account redirects via /profile to /login", async ({ page }) => {
    await page.goto("/account");
    await page.waitForURL((url) => url.pathname.includes("/login"), { timeout: 10000 });
    expect(page.url()).toContain("/login");
    expect(decodeURIComponent(page.url())).toContain("callbackUrl=/profile");
  });

  test("2. User with incomplete onboarding accessing /profile redirects to /onboarding", async ({ page }) => {
    await loginAsUser(page, incompleteEmail, TEST_PASSWORD, "/profile");
    await page.waitForURL((url) => url.pathname.includes("/onboarding"), { timeout: 10000 });
    expect(page.url()).toContain("/onboarding");
  });

  test("3. Fully onboarded user accesses /profile and /settings with pre-filled details", async ({ page }) => {
    await loginAsUser(page, testEmail, TEST_PASSWORD, "/profile");
    await expect(page.locator('[data-testid="profile-view-container"]')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid="profile-glass-name"]')).toContainText("خالد التازي");
    await expect(page.locator('[data-testid="profile-glass-details"]')).toContainText(testEmail);
    await expect(page.locator('[data-testid="profile-bookings-section"]')).toBeVisible();

    await page.goto("/settings");
    await expect(page.locator('[data-testid="settings-profile-section"]')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid="settings-name-input"]')).toHaveValue("خالد التازي");
    await expect(page.locator('[data-testid="settings-age-input"]')).toHaveValue("25");
  });

  test("4. User updates profile details (name, age) on /settings -> verified in DB", async ({ page }) => {
    await loginAsUser(page, testEmail, TEST_PASSWORD, "/settings");
    await expect(page.locator('[data-testid="settings-profile-section"]')).toBeVisible({ timeout: 15000 });

    await page.fill('[data-testid="settings-name-input"]', "خالد التازي المحدث");
    await page.fill('[data-testid="settings-age-input"]', "26");
    await page.click('[data-testid="settings-save-profile-btn"]');

    await page.waitForURL(/\/profile(?:\?|$)/, { timeout: 20000 });

    const updatedUser = await prisma.user.findUnique({ where: { id: userId } });
    expect(updatedUser?.name).toBe("خالد التازي المحدث");
    expect(updatedUser?.age).toBe(26);
  });

  test("5. User switches to Privacy & Security tab on /settings and updates password", async ({ page }) => {
    await loginAsUser(page, testEmail, TEST_PASSWORD, "/settings");
    await expect(page.locator('[data-testid="settings-view-container"]')).toBeVisible({ timeout: 15000 });

    await page.click('[data-testid="settings-tab-privacy-btn"]');
    await expect(page.locator('[data-testid="settings-privacy-section"]')).toBeVisible();

    await page.fill('[data-testid="settings-current-password-input"]', TEST_PASSWORD);
    await page.fill('[data-testid="settings-new-password-input"]', TEST_NEW_PASSWORD);
    await page.fill('[data-testid="settings-confirm-password-input"]', TEST_NEW_PASSWORD);
    await page.click('[data-testid="settings-update-password-btn"]');

    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 15000 });

    const updatedUser = await prisma.user.findUnique({ where: { id: userId } });
    const match = await bcrypt.compare(TEST_NEW_PASSWORD, updatedUser!.passwordHash!);
    expect(match).toBe(true);
    expect(updatedUser?.sessionVersion).toBe(2);
  });

  test("6. User views bookings and status badge on /profile", async ({ page }) => {
    await loginAsUser(page, testEmail, TEST_NEW_PASSWORD, "/profile");
    const bookingsSection = page.locator('[data-testid="profile-bookings-section"]');
    await expect(bookingsSection).toBeVisible({ timeout: 15000 });

    const booking = await prisma.booking.findFirst({ where: { userId } });
    expect(booking).toBeTruthy();

    const bookingCard = page.locator(`[data-testid="profile-booking-item-${booking!.id}"]`);
    await expect(bookingCard).toBeVisible();
    await expect(bookingCard).toContainText("مجلس إحياء التجريبي");
    await expect(page.locator(`[data-testid="booking-status-${booking!.id}"]`)).toBeVisible();
  });

  test("7. User clicks Sign Out from /settings -> session terminated and redirected to /login", async ({ page }) => {
    await loginAsUser(page, testEmail, TEST_NEW_PASSWORD, "/settings");
    await expect(page.locator('[data-testid="settings-view-container"]')).toBeVisible({ timeout: 15000 });

    await page.click('[data-testid="settings-tab-privacy-btn"]');
    await expect(page.locator('[data-testid="settings-signout-btn"]')).toBeVisible({ timeout: 10000 });

    await page.click('[data-testid="settings-signout-btn"]');
    await page.waitForURL((url) => url.pathname.includes("/login"), { timeout: 15000 });
    expect(page.url()).toContain("/login");
  });
});
