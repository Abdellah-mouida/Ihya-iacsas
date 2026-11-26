import { test, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import fs from "fs";
import sharp from "sharp";
import { assertDevBranchDatabase, loginAdmin } from "./helpers/admin-auth";

function isCloudinaryNotFound(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("error" in error)) {
    return false;
  }
  const details = error.error;
  return (
    typeof details === "object" && details !== null && "http_code" in details &&
    details.http_code === 404
  ) || ("http_code" in error && error.http_code === 404);
}

test.describe("Admin Polish, Contacts, Navbar Theme & Error Pages", () => {
  const testContactEmail = `contact-${randomBytes(12).toString("hex")}@example.test`;
  const bookingFixtureEmail = `booking-modal-${randomBytes(12).toString("hex")}@example.test`;

  test.beforeEach(async () => {
    assertDevBranchDatabase("Admin theme/contact test setup");
    try {
      await prisma.contactMessage.deleteMany({
        where: { email: testContactEmail },
      });
    } catch {
      // transient connection pool warmup
    }
  });

  test("1. Homepage contact form submits and saves to database", async ({ page }) => {
    await page.goto("/#contact");

    await page.fill("#name", "أحمد الإدريسي");
    await page.fill("#email", testContactEmail);
    await page.fill("#message", "السلام عليكم، نود الاستفسار عن فعاليات وأنشطة البرنامج القادمة.");

    await page.click('#contact button[type="submit"]');

    // Toast notification appears
    await expect(page.locator("[data-sonner-toast]").first()).toContainText(
      /تم إرسال رسالتك|Your message has been sent/i,
      { timeout: 20000 },
    );

    // Verify record in database
    const saved = await prisma.contactMessage.findFirst({
      where: { email: testContactEmail },
    });
    expect(saved).toBeTruthy();
    expect(saved?.name).toBe("أحمد الإدريسي");
  });

  test("2. Admin contacts page displays submitted messages", async ({ page }) => {
    // Seed a message
    await prisma.contactMessage.create({
      data: {
        name: "زائر للتجربة",
        email: testContactEmail,
        message: "رسالة تجريبية لاختبار لوحة التحكم",
      },
    });

    await loginAdmin(page);
    await page.goto("/admin/contacts");
    await expect(page.locator("body")).toContainText("زائر للتجربة", { timeout: 10000 });
    await expect(page.locator("body")).toContainText(testContactEmail);
  });

  test("3. Bookings admin table: row click opens detail modal", async ({ page }) => {
    const suffix = randomBytes(8).toString("hex");
    const event = await prisma.event.create({
      data: {
        slug: `booking-modal-${suffix}`,
        titleAr: `فعالية اختبار ${suffix}`,
        titleEn: `Booking modal test ${suffix}`,
        descriptionAr: "وصف اختبار",
        descriptionEn: "Test description",
        date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        time: "18:00",
        location: "طنجة",
        posterUrl: "/images/event-poster.jpg",
      },
    });
    try {
      await prisma.booking.create({
        data: {
          eventId: event.id,
          fullName: `سفيان العمري ${suffix}`,
          email: bookingFixtureEmail,
          city: "طنجة",
          age: 26,
          motive: "الرغبة في حضور المجلس القرآني والتعرف على البرنامج",
          confirmed: true,
        },
      });

      await loginAdmin(page);
      await page.goto("/admin/bookings");

      const row = page.locator("tr", { hasText: `سفيان العمري ${suffix}` }).first();
      await expect(row).toBeVisible({ timeout: 10000 });
      await row.click();

      const modal = page.getByTestId("booking-detail-modal");
      await expect(modal).toBeVisible();
      await expect(modal).toContainText(`سفيان العمري ${suffix}`);
      await expect(modal).toContainText("طنجة");
      await expect(modal).toContainText("الرغبة في حضور المجلس القرآني");
    } finally {
      await prisma.booking.deleteMany({ where: { email: bookingFixtureEmail } });
      await prisma.event.delete({ where: { id: event.id } });
    }
  });

  test("4. Navbar theme toggle works cleanly at top and scrolled states", async ({ page }) => {
    await page.goto("/");

    // Top state - test theme toggle
    const themeBtn = page.locator('header nav:first-of-type button[aria-label*="السمة"], header nav:first-of-type button[aria-label*="theme"]').first();
    await expect(themeBtn).toBeVisible();

    // Click to toggle
    await themeBtn.click();
    await page.waitForTimeout(400);

    // Scroll down
    await page.evaluate(() => window.scrollTo(0, 800));
    await page.waitForTimeout(500);

    // Scrolled navbar is visible
    const nav = page.locator("header nav").first();
    await expect(nav).toBeVisible();

    // Toggle theme again while scrolled
    const themeBtnScrolled = page.locator('header nav:first-of-type button[aria-label*="السمة"], header nav:first-of-type button[aria-label*="theme"]').first();
    await themeBtnScrolled.click();
    await page.waitForTimeout(400);
    await expect(nav).toBeVisible();
  });

  test("5. Custom 404 page renders Islamic motif and home CTA in light and dark mode", async ({ page }) => {
    // Light mode
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/page-that-does-not-exist-404");

    await expect(page.locator('[data-testid="page-not-found"]')).toBeVisible();
    await expect(page.locator('[data-testid="error-home-btn"]')).toBeVisible();

    // Dark mode
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/page-that-does-not-exist-404");
    await expect(page.locator('[data-testid="page-not-found"]')).toBeVisible();
  });

  test("6. Bilingual fields render with required validation and translate suggestion chips", async ({ page }) => {
    await loginAdmin(page);
    await page.goto("/admin/events");

    // Open create event modal
    const addBtn = page.locator("button", { hasText: /فعالية جديدة|New Event/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 10000 });
    await addBtn.click();

    // Verify both titleAr and titleEn inputs exist and are required
    const titleArInput = page.locator('input[name="titleAr"]');
    const titleEnInput = page.locator('input[name="titleEn"]');
    await expect(titleArInput).toBeVisible();
    await expect(titleEnInput).toBeVisible();
    await expect(titleArInput).toHaveAttribute("required", "");
    await expect(titleEnInput).toHaveAttribute("required", "");

    // Type Arabic text and test translation suggestion chip
    await titleArInput.fill("أمسية قرآنية شبابية");
    // Wait for translation debouncing & chip appearance
    const suggestionChip = page.locator("button[title='Accept'], button[title='قبول']").first();
    await expect(suggestionChip).toBeVisible({ timeout: 10000 });

    // Accept suggestion
    await suggestionChip.click();
    await expect(titleEnInput).not.toHaveValue("");

    // Also verify Gallery modal has required bilingual captions
    await page.goto("/admin/gallery");
    const addPhotoBtn = page.locator("button", { hasText: /إضافة صورة|إضافة أول صورة|Add Photo|Add First Photo/i }).first();
    await expect(addPhotoBtn).toBeVisible({ timeout: 10000 });
    await addPhotoBtn.click();

    const captionArInput = page.locator('input[name="captionAr"]');
    const captionEnInput = page.locator('input[name="captionEn"]');
    await expect(captionArInput).toBeVisible();
    await expect(captionEnInput).toBeVisible();
    await expect(captionArInput).toHaveAttribute("required", "");
    await expect(captionEnInput).toHaveAttribute("required", "");
  });

  test("7. Dedicated /gallery page loads photos grouped by date with interactive lightbox", async ({ page }) => {
    await page.goto("/gallery");
    await expect(page.locator("h1, h2").first()).toBeVisible({ timeout: 10000 });

    // Verify at least one photo card is present
    const photoButtons = page.locator("section button");
    await expect(photoButtons.first()).toBeVisible({ timeout: 15000 });

    // Click photo to open lightbox (DriftColumns continuously animates)
    await photoButtons.first().click({ force: true });
    const dialog = page.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();

    // Close lightbox via Escape
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  });

  test("8. Homepage gallery CTA navigates to /gallery and contact section has social links", async ({ page }) => {
    await page.goto("/");

    // Gallery CTA button
    const galleryCta = page.locator('a[href="/gallery"]');
    await expect(galleryCta.first()).toBeVisible();

    // Contact section social links
    const contact = page.locator("#contact");
    await expect(contact.locator('a[href*="facebook.com"]')).toBeVisible();
    await expect(contact.locator('a[href*="instagram.com"]')).toBeVisible();
    await expect(contact.locator('a[href*="youtube.com"]')).toBeVisible();
    await expect(page.locator("footer").locator('a[target="_blank"]')).toHaveCount(3);

    // Verify demo site disclaimer is completely gone
    await expect(page.locator("body")).not.toContainText("موقع تجريبي");
    await expect(page.locator("body")).not.toContainText("Demo site");
  });

  test("9. Admin upload modals show recommended image resolution and aspect ratio hints", async ({ page }) => {
    await loginAdmin(page);
    // Check Carousel hints
    await page.goto("/admin/carousel");
    const addCarouselBtn = page.locator("button", { hasText: /إضافة ملصق|إضافة أول ملصق|Add Poster/i }).first();
    await expect(addCarouselBtn).toBeVisible({ timeout: 10000 });
    await addCarouselBtn.click();
    await expect(page.locator("body")).toContainText("4:5");

    // Check Events hints
    await page.goto("/admin/events");
    const addEventBtn = page.locator("button", { hasText: /فعالية جديدة/i }).first();
    await expect(addEventBtn).toBeVisible({ timeout: 10000 });
    await addEventBtn.click();
    await expect(page.locator("body")).toContainText("1024");

    // Check Gallery hints
    await page.goto("/admin/gallery");
    const addGalleryBtn = page.locator("button", { hasText: /إضافة صورة|إضافة أول صورة/i }).first();
    await expect(addGalleryBtn).toBeVisible({ timeout: 10000 });
    await addGalleryBtn.click();
    await expect(page.locator("body")).toContainText("4:3");
  });

  test("10. Admin event creation supports 2.5-4MB images and rejects >8MB images client-side", async ({ page }) => {
    test.setTimeout(90000);

    const suffix = randomBytes(8).toString("hex");
    const testEventTitleAr = `فعالية اختبارية بحجم صورة كبير ${suffix}`;
    const testEventTitleEn = `Large Image Upload Test Event ${suffix}`;

    // Ensure 8.5MB test file exists
    const path8MB = "/tmp/ihyaa-test-8.5mb.jpg";
    if (!fs.existsSync(path8MB) || fs.statSync(path8MB).size < 8 * 1024 * 1024) {
      fs.writeFileSync(path8MB, Buffer.alloc(8.5 * 1024 * 1024));
    }

    // Ensure 3MB valid JPEG exists (without requiring ffmpeg)
    const path3MB = "/tmp/ihyaa-test-3mb.jpg";
    if (!fs.existsSync(path3MB) || fs.statSync(path3MB).size < 2.5 * 1024 * 1024 || fs.statSync(path3MB).size >= 4 * 1024 * 1024) {
      const width = 1600;
      const height = 1200;
      const raw = randomBytes(width * height * 3);
      for (let quality = 94; quality >= 50; quality -= 4) {
        await sharp(raw, { raw: { width, height, channels: 3 } })
          .jpeg({ quality, chromaSubsampling: "4:4:4" })
          .toFile(path3MB);
        const size = fs.statSync(path3MB).size;
        if (size > 2.5 * 1024 * 1024 && size < 4 * 1024 * 1024) break;
      }
    }

    const stat3MB = fs.statSync(path3MB);
    expect(stat3MB.size).toBeGreaterThan(2.5 * 1024 * 1024);
    expect(stat3MB.size).toBeLessThan(4 * 1024 * 1024);

    await loginAdmin(page);
    await page.goto("/admin/events");

    const addEventBtn = page.locator("button", { hasText: /فعالية جديدة|New Event/i }).first();
    await expect(addEventBtn).toBeVisible({ timeout: 10000 });
    await addEventBtn.click();

    const fileInput = page.locator('input[name="image"]');
    await expect(fileInput).toBeVisible({ timeout: 5000 });

    // 1. Selecting >8MB file triggers instant client-side validation toast and clears file
    await fileInput.setInputFiles(path8MB);
    await expect(page.locator("body")).toContainText(
      /حجم ملف الصورة يتجاوز الحد الأقصى|exceeds the 8MB limit/i,
      { timeout: 5000 }
    );
    expect(await fileInput.inputValue()).toBe("");

    // 2. Select valid 3MB image and confirm cropper dialog if opened
    await fileInput.setInputFiles(path3MB);
    const cropConfirmBtn = page.getByTestId("cropper-confirm-btn");
    if (await cropConfirmBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await cropConfirmBtn.click();
      await expect(cropConfirmBtn).not.toBeVisible({ timeout: 10000 });
    }
    await page.fill('input[name="titleAr"]', testEventTitleAr);
    await page.fill('input[name="titleEn"]', testEventTitleEn);
    await page.fill('input[name="location"]', "مراكش - المركز الثقافي");

    // Submit form (Server Action execution with 3MB multipart payload)
    const submitBtn = page.locator('button[type="submit"]', { hasText: /حفظ الفعالية|إضافة الفعالية|Save|Add/i }).first();
    await submitBtn.click();

    // Verify modal closes and new event appears in list
    await expect(page.locator("body")).toContainText(testEventTitleAr, { timeout: 35000 });

    // Verify record in database
    const created = await prisma.event.findFirst({
      where: { titleEn: testEventTitleEn },
    });
    expect(created).toBeTruthy();
    expect(created?.titleAr).toBe(testEventTitleAr);
    expect(created?.posterUrl).toMatch(/^https:\/\/res\.cloudinary\.com\//);

    await prisma.event.deleteMany({ where: { titleEn: testEventTitleEn } });
  });

  test("11. Islamic geometric themed toast notifications with glassmorphism, RTL/LTR awareness, and timeout safety net", async ({
    page,
  }) => {
    const testEmail = `toast.${randomBytes(12).toString("hex")}@example.test`;
    await prisma.contactMessage.deleteMany({
      where: { email: testEmail },
    });

    // 1. Visit homepage (default RTL Arabic)
    await page.goto("/#contact");

    // Submit contact message to trigger success toast
    await page.locator("#name").fill("أحمد الفاسي");
    await page.locator("#email").fill(testEmail);
    await page.locator("#message").fill("اختبار نظام التنبيهات الإسلامي المصمم");

    const submitBtn = page.locator('button[type="submit"]', { hasText: /إرسال الرسالة|Send Message/i });
    await submitBtn.click();

    // Verify toast appears
    const toast = page.locator("[data-sonner-toast]");
    await expect(toast).toBeVisible({ timeout: 20000 });

    // Verify toaster direction in Arabic
    const toaster = page.locator("[data-sonner-toaster]");
    await expect(toaster).toHaveAttribute("dir", "rtl");

    // Verify Islamic Geometric 8-pointed star success icon
    const icon = toast.locator('[data-testid="toast-icon-success"]');
    await expect(icon).toBeVisible();

    // Verify glassmorphic class
    await expect(toast).toHaveClass(/cn-toast/);

    // Verify localized toast title (status label prefix was removed in toast overhaul)
    const toastTitle = toast.locator("[data-title]");
    await expect(toastTitle).toContainText("تم إرسال رسالتك!");

    // Verify typography and clean soft floating shadow (no corner yellow accent ::after)
    const toastStyles = await toast.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      const afterComputed = window.getComputedStyle(el, "::after");
      return {
        boxShadow: computed.boxShadow,
        afterContent: afterComputed.content,
        afterWidth: afterComputed.width,
        fontFamily: computed.fontFamily,
      };
    });
    expect(toastStyles.afterContent === "none" || toastStyles.afterWidth === "0px" || toastStyles.afterWidth === "auto").toBeTruthy();
    expect(toastStyles.boxShadow).toMatch(/rgba\(0,\s*0,\s*0/);

    // Verify close button dismisses toast
    const activeToast = page.locator('[data-sonner-toast]:not([data-removed="true"])').last();
    const closeBtn = activeToast.locator("[data-close-button]");
    if (await closeBtn.isVisible()) {
      await closeBtn.click({ force: true });
    }
    await expect(activeToast).not.toBeVisible({ timeout: 5000 });

    // Clean up DB contact message
    await prisma.contactMessage.deleteMany({
      where: { email: testEmail },
    });

    // 2. Switch language to English (LTR) and verify toaster dir updates
    const langBtn = page.locator("button", { hasText: /English/i }).first();
    if (await langBtn.isVisible()) {
      await langBtn.click();
      await page.waitForTimeout(500);

      // Trigger English submission
      await page.locator("#name").fill("Ahmed Fassi");
      await page.locator("#email").fill(testEmail);
      await page.locator("#message").fill("Testing LTR toast notification");
      const engSubmitBtn = page.locator('button[type="submit"]').first();
      await engSubmitBtn.click();

      await expect(toast).toBeVisible({ timeout: 20000 });
      await expect(toaster).toHaveAttribute("dir", "ltr");

      // Verify English localized toast title
      const engToastTitle = toast.locator("[data-title]");
      await expect(engToastTitle).toContainText("Your message was sent!");

      // Verify close button dismisses
      const engActiveToast = page.locator('[data-sonner-toast]:not([data-removed="true"])').last();
      const engCloseBtn = engActiveToast.locator("[data-close-button]");
      if (await engCloseBtn.isVisible()) {
        await engCloseBtn.click({ force: true });
      }

      await prisma.contactMessage.deleteMany({
        where: { email: testEmail },
      });
    }
  });

  test("12. In-app confirmation dialog replaces native confirm() sitewide with accessible modal, cancel and confirm actions", async ({
    page,
  }) => {
    // Flag to ensure NO native browser dialog is triggered
    let nativeDialogTriggered = false;
    page.on("dialog", () => {
      nativeDialogTriggered = true;
    });

    const testContactEmail = `dialog-${randomBytes(12).toString("hex")}@example.test`;
    const contact = await prisma.contactMessage.create({
      data: {
        name: "Confirm Dialog Tester",
        email: testContactEmail,
        message: "Testing custom accessible confirmation dialog",
      },
    });

    try {
      await loginAdmin(page);
      await page.goto("/admin/contacts");

      const messageCard = page.locator("div", { hasText: testContactEmail }).first();
      await expect(messageCard).toBeVisible({ timeout: 10000 });

      // Click delete button for the message
      const deleteBtn = page.locator(`[data-testid="delete-contact-${contact.id}"]`);
      await expect(deleteBtn).toBeVisible({ timeout: 5000 });
      await deleteBtn.click();

      // Assert custom in-app confirm dialog appears
      const confirmDialog = page.locator('[data-testid="confirm-dialog"]');
      await expect(confirmDialog).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[data-testid="confirm-dialog-title"]')).toBeVisible();
      await expect(page.locator('[data-testid="confirm-dialog-description"]')).toBeVisible();

      // 1. Cancel action: clicking cancel closes dialog, message remains
      const cancelBtn = page.locator('[data-testid="confirm-dialog-cancel"]');
      await cancelBtn.click();
      await expect(confirmDialog).not.toBeVisible({ timeout: 5000 });

      // Message still exists in DB and on page
      const checkRecord = await prisma.contactMessage.findUnique({ where: { id: contact.id } });
      expect(checkRecord).not.toBeNull();
      await expect(messageCard).toBeVisible();

      // 2. Confirm action: clicking delete again, then clicking confirm executes deletion
      await deleteBtn.click();
      await expect(confirmDialog).toBeVisible({ timeout: 5000 });
      const confirmActionBtn = page.locator('[data-testid="confirm-dialog-confirm"]');
      await confirmActionBtn.click();

      // Dialog dismisses, server delete toast confirms completion, and message disappears
      await expect(confirmDialog).not.toBeVisible({ timeout: 5000 });
      await expect(page.locator("[data-sonner-toast]").filter({ hasText: /تم حذف الرسالة بنجاح|Contact message deleted/i })).toBeVisible({ timeout: 15000 });
      await expect(page.locator("div", { hasText: testContactEmail })).not.toBeVisible({ timeout: 10000 });

      // DB record is gone
      const deletedRecord = await prisma.contactMessage.findUnique({ where: { id: contact.id } });
      expect(deletedRecord).toBeNull();

      // Ensure NO native browser confirm/alert dialog was triggered
      expect(nativeDialogTriggered).toBe(false);
    } finally {
      await prisma.contactMessage.deleteMany({ where: { email: testContactEmail } });
    }
  });

  test("13. Admin cleanup: slugs and slug input hidden, Auto Dot Active removed, immutable slug preserved on title edit (Task 8)", async ({
    page,
  }) => {
    test.setTimeout(90000);

    const suffix = randomBytes(8).toString("hex");
    const originalTitleAr = `فعالية اختبارية ${suffix}`;
    const originalTitleEn = `Test event ${suffix}`;
    const initialEvent = await prisma.event.create({
      data: {
        slug: `immutable-slug-${suffix}`,
        titleAr: originalTitleAr,
        titleEn: originalTitleEn,
        descriptionAr: "وصف اختبار",
        descriptionEn: "Test description",
        date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        time: "18:00",
        location: "الرباط",
        posterUrl: "/images/event-poster.jpg",
      },
    });
    const testEventId = initialEvent.id;
    const originalSlug = initialEvent.slug;

    try {
      await loginAdmin(page);
      await page.goto("/admin/events");

      // 1. Assert "Auto Dot Active" / "مؤشر نشط تلقائياً" text is NOT present anywhere on the page
      await expect(page.locator("body")).not.toContainText("Auto Dot Active");
      await expect(page.locator("body")).not.toContainText("مؤشر نشط تلقائياً");

      // 2. Assert slug badge (e.g. `/{majlis-ihyaa-2026}`) is NOT rendered in event list
      await expect(page.locator("body")).not.toContainText(`/${originalSlug}`);

      // 3. Assert "Add Event" modal has NO slug input
      const addEventBtn = page.locator("button", { hasText: /فعالية جديدة|New Event/i }).first();
      await expect(addEventBtn).toBeVisible({ timeout: 10000 });
      await addEventBtn.click();

      // Check modal does NOT have slug input
      const slugInput = page.locator('input[name="slug"]');
      expect(await slugInput.count()).toBe(0);
      await expect(page.locator("body")).not.toContainText("URL Slug");
      await expect(page.locator("body")).not.toContainText("المعرف الرابط (Slug)");

      // Close modal and wait for it to disappear
      const closeBtn = page.locator("button", { hasText: /إلغاء|Cancel/i }).first();
      await closeBtn.click();
      await expect(slugInput).not.toBeVisible({ timeout: 5000 });

      // 4. Edit existing event and verify slug is hidden in edit modal
      const editBtn = page.locator(`[data-testid="edit-event-${testEventId}"]`).first();
      await expect(editBtn).toBeVisible({ timeout: 10000 });
      await editBtn.click();

      // Wait for edit modal to appear
      await expect(page.locator("text=تعديل الفعالية")).toBeVisible({ timeout: 5000 });
      expect(await slugInput.count()).toBe(0);

      // 5. Change event title and save
      const updatedTitleAr = `${originalTitleAr} - نسخة معدلة`;
      const titleArInput = page.locator('input[name="titleAr"]');
      await titleArInput.fill(updatedTitleAr);

      const submitBtn = page.locator('button[type="submit"]', { hasText: /حفظ التغييرات|حفظ|Save|Add/i }).first();
      await submitBtn.click();

      // Wait for modal to close and update to appear
      await expect(page.locator("body")).toContainText(updatedTitleAr, { timeout: 30000 });

      // 6. Verify slug is STILL strictly identical in database (IMMUTABLE on title edit)
      const afterUpdate = await prisma.event.findUnique({ where: { id: testEventId } });
      expect(afterUpdate?.titleAr).toBe(updatedTitleAr);
      expect(afterUpdate?.slug).toBe(originalSlug);
    } finally {
      await prisma.event.delete({ where: { id: testEventId } });
    }
  });

  test("14. Cloudinary image lifecycle: derive public_id, delete asset on record deletion and replacement, graceful failure handling", async ({
    page,
  }) => {
    test.setTimeout(90000);

    const {
      extractCloudinaryPublicId,
      deleteImageFromCloudinary,
      uploadImageToCloudinaryDetailed,
      cloudinary,
    } = await import("../src/lib/cloudinary");

    // 1. Assert public_id extraction across multiple URL varieties
    const sampleCloudinaryUrl =
      "https://res.cloudinary.com/dp5cuxwyi/image/upload/v1791556589/ihyaa-events/test_asset_123.png";
    const sampleTransformedUrl =
      "https://res.cloudinary.com/dp5cuxwyi/image/upload/c_fill,w_400/v1791556589/ihyaa-gallery/transformed_asset.jpg";
    const localUrl = "/images/event-poster.jpg";
    const externalUrl = "https://images.unsplash.com/photo-1234567";

    expect(extractCloudinaryPublicId(sampleCloudinaryUrl)).toBe("ihyaa-events/test_asset_123");
    expect(extractCloudinaryPublicId(sampleTransformedUrl)).toBe("ihyaa-gallery/transformed_asset");
    expect(extractCloudinaryPublicId(localUrl)).toBeNull();
    expect(extractCloudinaryPublicId(externalUrl)).toBeNull();
    expect(extractCloudinaryPublicId("ihyaa-carousel/raw_id")).toBe("ihyaa-carousel/raw_id");

    // 2. Upload test image A to Cloudinary
    const base64Pixel =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const uploadA = await uploadImageToCloudinaryDetailed(base64Pixel, "ihyaa-gallery");
    expect(uploadA.secure_url).toContain("res.cloudinary.com");
    expect(uploadA.public_id).toBeTruthy();

    const publicIdA = uploadA.public_id;

    // Verify Asset A exists in Cloudinary
    const resourceA = await cloudinary.api.resource(publicIdA);
    expect(resourceA.public_id).toBe(publicIdA);

    // 3. Create a test gallery photo record referencing Asset A
    const photo = await prisma.galleryPhoto.create({
      data: {
        imageUrl: uploadA.secure_url,
        captionAr: "صورة اختبار دورة حياة الصورة",
        captionEn: "Test lifecycle photo",
      },
    });

    try {
      // 4. Upload test image B to Cloudinary
      const uploadB = await uploadImageToCloudinaryDetailed(base64Pixel, "ihyaa-gallery");
      const publicIdB = uploadB.public_id;

      // 5. Test Replace via authenticated /admin/gallery UI
      await loginAdmin(page);
      await page.goto("/admin/gallery");

      const editBtn = page.getByTestId(`edit-gallery-${photo.id}`);
      await expect(editBtn).toBeVisible({ timeout: 15000 });
      await editBtn.click();

      await page.fill('input[name="captionAr"]', "صورة اختبار معدلة");
      await page.fill('input[name="captionEn"]', "Updated test lifecycle photo");
      await page.fill('input[name="imageUrl"]', uploadB.secure_url);
      await page.locator('form button[type="submit"]').click();

      await expect(
        page.locator("[data-sonner-toast]").filter({ hasText: /تم تحديث الصورة|updated/i }),
      ).toBeVisible({ timeout: 15000 });

      // Verify asset B exists in Cloudinary
      const resourceB = await cloudinary.api.resource(publicIdB);
      expect(resourceB.public_id).toBe(publicIdB);

      // Give Cloudinary destroy callback a moment to complete
      await new Promise((r) => setTimeout(r, 2000));

      // Verify asset A was destroyed in Cloudinary
      let assetAStillExists = true;
      try {
        await cloudinary.api.resource(publicIdA);
      } catch (notFoundErr: unknown) {
        if (isCloudinaryNotFound(notFoundErr)) {
          assetAStillExists = false;
        } else {
          throw notFoundErr;
        }
      }
      expect(assetAStillExists).toBe(false);

      // 6. Test Delete via authenticated /admin/gallery UI
      const deleteBtn = page.getByTestId(`delete-gallery-${photo.id}`);
      await expect(deleteBtn).toBeVisible({ timeout: 10000 });
      await deleteBtn.click();
      await page.getByTestId("confirm-dialog-confirm").click();

      await expect(
        page.locator("[data-sonner-toast]").filter({ hasText: /تم حذف الصورة|deleted/i }),
      ).toBeVisible({ timeout: 15000 });

      // Give Cloudinary destroy callback a moment to complete
      await new Promise((r) => setTimeout(r, 2000));

      // Verify asset B was destroyed in Cloudinary
      let assetBStillExists = true;
      try {
        await cloudinary.api.resource(publicIdB);
      } catch (notFoundErr: unknown) {
        if (isCloudinaryNotFound(notFoundErr)) {
          assetBStillExists = false;
        } else {
          throw notFoundErr;
        }
      }
      expect(assetBStillExists).toBe(false);

      // Verify DB record is gone
      const dbCheck = await prisma.galleryPhoto.findUnique({ where: { id: photo.id } });
      expect(dbCheck).toBeNull();
    } finally {
      // Cleanup safety
      await deleteImageFromCloudinary(publicIdA);
      await prisma.galleryPhoto.deleteMany({ where: { id: photo.id } });
    }

    // 7. Test Graceful Failure: deleting non-existent asset does not throw
    const nonExistentResult = await deleteImageFromCloudinary("ihyaa-events/non_existent_random_xyz_999");
    expect(nonExistentResult.success).toBe(true); // destroy returns { result: 'not found' } gracefully
  });

  test("15. Custom selects everywhere: zero native <select> elements in codebase, custom Radix Select component with theme styling, RTL/LTR support, and functional filter interactions", async ({
    page,
  }) => {
    test.setTimeout(90000);

    // 1. Audit all source files to verify 0 native <select> elements exist anywhere in src/
    const fs = await import("fs");
    const path = await import("path");

    function findTsxFiles(dir: string, fileList: string[] = []): string[] {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
          findTsxFiles(fullPath, fileList);
        } else if (file.endsWith(".tsx") || file.endsWith(".jsx")) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }

    const allTsxFiles = findTsxFiles(path.resolve(process.cwd(), "src"));
    const filesWithNativeSelect: string[] = [];

    for (const filePath of allTsxFiles) {
      const content = fs.readFileSync(filePath, "utf-8");
      // Check for <select or <select> tag in JSX (excluding custom <Select or words like 'selected')
      if (/<select[\s>]/.test(content)) {
        filesWithNativeSelect.push(path.relative(process.cwd(), filePath));
      }
    }
    expect(filesWithNativeSelect).toEqual([]);

    // 2. Log in to admin and navigate to bookings page
    await loginAdmin(page);
    await page.goto("/admin/bookings");
    await expect(page.locator("h1")).toBeVisible({ timeout: 15000 });

    // 3. Confirm 0 standard/non-aria-hidden native select elements exist in the live DOM
    const nonAriaHiddenSelects = page.locator("select:not([aria-hidden='true'])");
    expect(await nonAriaHiddenSelects.count()).toBe(0);

    // 4. Confirm custom Radix Select triggers are present
    const statusSelect = page.locator('[data-testid="status-filter-select"]');
    const eventSelect = page.locator('[data-testid="event-filter-select"]');

    await expect(statusSelect).toBeVisible({ timeout: 10000 });
    await expect(eventSelect).toBeVisible({ timeout: 10000 });

    // Assert custom data-slot attribute from our custom SelectTrigger
    expect(await statusSelect.getAttribute("data-slot")).toBe("select-trigger");

    // 5. Open Status Select and verify custom popover options
    await statusSelect.click();
    const selectContent = page.locator('[data-slot="select-content"]');
    await expect(selectContent).toBeVisible({ timeout: 5000 });

    // Verify styled options
    const confirmedOption = page.locator('[data-slot="select-item"]', {
      hasText: /مؤكد|Confirmed/i,
    });
    await expect(confirmedOption).toBeVisible();

    // Select "Confirmed" / "مؤكد"
    await confirmedOption.click();

    // Verify popover closed and value changed
    await expect(selectContent).not.toBeVisible({ timeout: 5000 });
    await expect(statusSelect).toContainText(/مؤكد|Confirmed/i);

    // 6. Test Event filter Select
    await eventSelect.click();
    const eventSelectContent = page.locator('[data-slot="select-content"]');
    await expect(eventSelectContent).toBeVisible({ timeout: 5000 });
    const allEventsOption = page.locator('[data-slot="select-item"]', {
      hasText: /جميع الفعاليات|All Events/i,
    });
    await expect(allEventsOption).toBeVisible();
    await allEventsOption.click();
    await expect(eventSelectContent).not.toBeVisible({ timeout: 5000 });
  });
});
