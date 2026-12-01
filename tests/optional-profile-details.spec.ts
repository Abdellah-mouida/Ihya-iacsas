import { test, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import {
  TEST_ADMIN,
  ensureTestUser,
  loginAs,
} from "./helpers/admin-auth";

assertDevBranchDatabase("Optional profile details test");

const TEST_PROFILE_USER = {
  email: `profile.tester.${randomBytes(12).toString("hex")}@example.test`,
  password: `Profile-${randomBytes(18).toString("base64url")}!`,
  fullName: "حسام رحالة تجريبي",
  role: "USER" as const,
  city: "tetouan",
  age: 23,
};

test.describe("Optional Profile Details on /settings", () => {
  test.setTimeout(60_000);

  test.beforeAll(async () => {
    await ensureTestUser(TEST_ADMIN);
    await ensureTestUser(TEST_PROFILE_USER);
  });

  test.afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [TEST_PROFILE_USER.email, TEST_ADMIN.email] } },
    }).catch(() => {});
  });

  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
  });

  test("1. User can view optional profile section with inputs and tag editors on /settings", async ({
    page,
  }) => {
    await loginAs(page, TEST_PROFILE_USER, "/settings");
    await page.goto("/settings");

    const section = page.locator('[data-testid="settings-profile-section"]');
    await expect(section).toBeVisible({ timeout: 15000 });

    await expect(page.locator('[data-testid="settings-bio-input"]')).toBeVisible();
    await expect(page.locator('[data-testid="settings-studylevel-input"]')).toBeVisible();
    await expect(page.locator('[data-testid="settings-institution-input"]')).toBeVisible();
    await expect(page.locator('[data-testid="settings-interests-container"]')).toBeVisible();
    await expect(page.locator('[data-testid="settings-skills-container"]')).toBeVisible();
    await expect(page.locator('[data-testid="settings-languages-container"]')).toBeVisible();
    await expect(page.locator('[data-testid="settings-volunteer-container"]')).toBeVisible();
  });

  test("2. User can enter bio, study, institution, and add custom tags on /settings", async ({
    page,
  }) => {
    await loginAs(page, TEST_PROFILE_USER, "/settings");
    await page.goto("/settings");
    await expect(page.locator('[data-testid="settings-profile-section"]')).toBeVisible({ timeout: 15000 });

    const bioText = "طالب جامعي ومهتم بالتخييم والأنشطة الشبابية وتطوير المهارات.";
    await page.locator('[data-testid="settings-bio-input"]').fill(bioText);
    await page.locator('[data-testid="settings-studylevel-input"]').fill("Master Degree in Data Science");
    await page.locator('[data-testid="settings-institution-input"]').fill("Abdelmalek Essaadi University");

    await page.locator('[data-testid="settings-interests-input"]').fill("Reading");
    await page.locator('[data-testid="settings-interests-add-btn"]').click();
    await expect(page.locator('[data-testid="settings-interests-tag-0"]')).toContainText("Reading");

    await page.locator('[data-testid="settings-skills-input"]').fill("Problem Solving");
    await page.locator('[data-testid="settings-skills-add-btn"]').click();
    await expect(page.locator('[data-testid="settings-skills-tag-0"]')).toContainText("Problem Solving");

    await page.locator('[data-testid="settings-languages-input"]').fill("Arabic");
    await page.locator('[data-testid="settings-languages-add-btn"]').click();
    await expect(page.locator('[data-testid="settings-languages-tag-0"]')).toContainText("Arabic");

    await page.locator('[data-testid="settings-save-profile-btn"]').click();
    await page.waitForURL(/\/profile(?:\?|$)/, { timeout: 20000 });

    // Return to /settings and verify persisted data
    await page.goto("/settings");
    await expect(page.locator('[data-testid="settings-bio-input"]')).toHaveValue(bioText, { timeout: 15000 });
    await expect(page.locator('[data-testid="settings-studylevel-input"]')).toHaveValue(
      "Master Degree in Data Science",
    );
    await expect(page.locator('[data-testid="settings-institution-input"]')).toHaveValue(
      "Abdelmalek Essaadi University",
    );
    await expect(page.locator('[data-testid="settings-skills-tag-0"]')).toContainText("Problem Solving");
  });

  test("3. Server strips HTML tags and enforces plain text sanitization", async ({
    page,
  }) => {
    await loginAs(page, TEST_PROFILE_USER, "/settings");
    await page.goto("/settings");
    await expect(page.locator('[data-testid="settings-profile-section"]')).toBeVisible({ timeout: 15000 });

    await page.locator('[data-testid="settings-bio-input"]').fill(
      "<b>Bold Leader</b> <script>alert('xss')</script> Passionate camper",
    );
    await page.locator('[data-testid="settings-institution-input"]').fill(
      "<a href='https://evil.com'>University Tech</a>",
    );

    await page.locator('[data-testid="settings-save-profile-btn"]').click();
    await page.waitForURL(/\/profile(?:\?|$)/, { timeout: 20000 });

    const userInDb = await prisma.user.findUnique({
      where: { email: TEST_PROFILE_USER.email },
      select: { bio: true, institution: true },
    });

    expect(userInDb?.bio).not.toBeNull();
    expect(userInDb?.bio).not.toContain("<b>");
    expect(userInDb?.bio).not.toContain("<script>");
    expect(userInDb?.bio).toContain("Bold Leader  Passionate camper");

    expect(userInDb?.institution).not.toBeNull();
    expect(userInDb?.institution).not.toContain("<a");
    expect(userInDb?.institution).toContain("University Tech");
  });

  test("4. Community Administrator can view optional details in User Details Dialog", async ({
    page,
  }) => {
    const target = await prisma.user.findUnique({
      where: { email: TEST_PROFILE_USER.email },
    });
    expect(target).not.toBeNull();

    await loginAs(page, TEST_ADMIN, "/admin/users");
    await page.goto("/admin/users");

    const searchInput = page.locator('[data-testid="users-search-input"]');
    await expect(searchInput).toBeVisible({ timeout: 15000 });
    await searchInput.fill(TEST_PROFILE_USER.email);
    await searchInput.press("Enter");

    const targetRow = page.locator(`[data-testid="user-row-${target!.id}"]`);
    await expect(targetRow).toBeVisible({ timeout: 15000 });

    const actionBtn = page.locator(`[data-testid="user-actions-btn-${target!.id}"]`);
    await expect(actionBtn).toBeVisible({ timeout: 10000 });
    await actionBtn.click();

    const viewDetailsItem = page.locator(`[data-testid="view-user-${target!.id}"]`);
    await expect(viewDetailsItem).toBeVisible({ timeout: 5000 });
    await viewDetailsItem.click();

    const detailsDialog = page.locator('[data-testid="user-details-dialog"]');
    await expect(detailsDialog).toBeVisible({ timeout: 10000 });

    const optionalSection = page.locator('[data-testid="admin-user-optional-details"]');
    await expect(optionalSection).toBeVisible();
    await expect(optionalSection).toContainText("Bold Leader");
    await expect(optionalSection).toContainText("University Tech");
  });

  test("5. Privacy Policy page documents optional profile fields & RBAC", async ({
    page,
  }) => {
    await page.goto("/privacy");
    await expect(page.locator('[data-testid="privacy-page"]')).toBeVisible();

    await expect(page.locator('[data-testid="privacy-section-collection"]')).toBeVisible();
    await expect(page.locator('[data-testid="privacy-section-security"]')).toBeVisible();
  });

  test("6. Responsive layout at 320px viewport without overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    await loginAs(page, TEST_PROFILE_USER, "/settings");
    await page.goto("/settings");

    const section = page.locator('[data-testid="settings-profile-section"]');
    await expect(section).toBeVisible({ timeout: 15000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflow).toBe(true);
  });
});
