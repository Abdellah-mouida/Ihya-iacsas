import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

const SUITES = {
  unit: [
    "tests/audit-baseline.spec.ts",
    "tests/audit-query.spec.ts",
    "tests/audit-safety.spec.ts",
    "tests/audit-sanitize.spec.ts",
    "tests/branch-idempotency.integration.spec.ts",
    "tests/branch-validation.spec.ts",
    "tests/chat-crypto.unit.spec.ts",
    "tests/chat-realtime.unit.spec.ts",
    "tests/email-safety.spec.ts",
    "tests/i18n-audit.spec.ts",
    "tests/notifications.unit.spec.ts",
    "tests/onboarding-guard.unit.spec.ts",
    "tests/roles-foundation.spec.ts",
    "tests/seo-foundation.unit.spec.ts",
    "tests/security-sanitize-regex-t5.spec.ts",
    "tests/user-deletion-cascade.integration.spec.ts",
  ],
  security: [
    "tests/api-v1.spec.ts",
    "tests/api-v1-admin-parity.spec.ts",
    "tests/api-v1-chat-attachments.spec.ts",
    "tests/api-v1-push-delivery.spec.ts",
    "tests/api-v1-push-tokens.spec.ts",
    "tests/mobile-api-t1.spec.ts",
    "tests/security-booking-concurrency.spec.ts",
    "tests/security-booking-otp-removed.spec.ts",
    "tests/security-dashboard-auth.spec.ts",
    "tests/security-defense-in-depth.spec.ts",
    "tests/security-events-auth.spec.ts",
    "tests/security-friends-ratelimit.spec.ts",
    "tests/security-gallery-albums-t5.spec.ts",
    "tests/security-headers.spec.ts",
    "tests/security-input-errors.spec.ts",
    "tests/security-middleware-csrf.spec.ts",
    "tests/security-oauth-verified.spec.ts",
    "tests/security-otp-secret.spec.ts",
    "tests/security-rate-limit.spec.ts",
    "tests/security-session-revocation.spec.ts",
    "tests/security-temp-password-bypass.spec.ts",
    "tests/security-upload-cloudinary.spec.ts",
  ],
  auth: [
    "tests/auth-account.spec.ts",
    "tests/auth-forgot-change-password.spec.ts",
    "tests/auth-login.spec.ts",
    "tests/auth-onboarding.spec.ts",
    "tests/auth-routing.spec.ts",
    "tests/auth-signup.spec.ts",
    "tests/auth-task1-fixes.spec.ts",
    "tests/auth-texture-coverage.spec.ts",
    "tests/avatar-consistency.spec.ts",
    "tests/login-form-restoration.spec.ts",
    "tests/navbar-auth.spec.ts",
    "tests/oauth-google-verified-t3.spec.ts",
    "tests/onboarding-mobile-input.spec.ts",
    "tests/onboarding-required-e2e.spec.ts",
    "tests/optional-profile-details.spec.ts",
    "tests/profile-cover-regression.spec.ts",
    "tests/profile-settings-mobile.spec.ts",
    "tests/profile-soft-shadows.spec.ts",
    "tests/settings-edit-profile.spec.ts",
    "tests/user-avatar.spec.ts",
  ],
  chat: [
    "tests/chat-attachments-ui.spec.ts",
    "tests/chat-deep-links-t3.spec.ts",
    "tests/chat-dm-mobile-overflow.spec.ts",
    "tests/chat-e2e-full.spec.ts",
    "tests/chat-friends.spec.ts",
    "tests/chat-idor.spec.ts",
    "tests/chat-mobile-whatsapp.spec.ts",
    "tests/chat-moderation.spec.ts",
    "tests/chat-realtime.spec.ts",
    "tests/chat-rooms.spec.ts",
    "tests/chat-send-queue-t10.spec.ts",
    "tests/chat-ui.spec.ts",
    "tests/chat-whatsapp-t4.spec.ts",
    "tests/notifications-friend-actions-t9.spec.ts",
    "tests/notifications.spec.ts",
    "tests/public-chat-dot-only-t7.spec.ts",
  ],
  admin: [
    "tests/admin-access-gate.spec.ts",
    "tests/admin-and-theme.spec.ts",
    "tests/admin-branches-actions.spec.ts",
    "tests/admin-datetime-picker.spec.ts",
    "tests/admin-logs.spec.ts",
    "tests/admin-sidebar-density.spec.ts",
    "tests/admin-themes-404.spec.ts",
    "tests/admin-user-activity.spec.ts",
    "tests/admin-users.spec.ts",
    "tests/booking-approval-email.spec.ts",
    "tests/booking-auth-cutover.spec.ts",
    "tests/booking-edit-action-responsive.spec.ts",
    "tests/booking-flow.spec.ts",
    "tests/booking-user-isolation.spec.ts",
    "tests/capacity-waitlist.spec.ts",
    "tests/task2-admin-dialogs.spec.ts",
  ],
  ui: [
    "tests/about-composition.spec.ts",
    "tests/accessibility-axe.spec.ts",
    "tests/active-nav-pill.spec.ts",
    "tests/album-stack-t2.spec.ts",
    "tests/branch-gallery.spec.ts",
    "tests/branch-marker-layout.spec.ts",
    "tests/error-pages.spec.ts",
    "tests/events-visual-fixes.spec.ts",
    "tests/footer-mdx.spec.ts",
    "tests/four-themes-settings.spec.ts",
    "tests/gallery-albums-t4.spec.ts",
    "tests/gallery-grid-size-t1.spec.ts",
    "tests/gallery-low-power-t4.spec.ts",
    "tests/gallery-pagination.spec.ts",
    "tests/hero-image-shadow.spec.ts",
    "tests/hero-photo-visibility.spec.ts",
    "tests/home-content-social.spec.ts",
    "tests/home-section-seams.spec.ts",
    "tests/image-cropper.spec.ts",
    "tests/image-sizes.spec.ts",
    "tests/legal-pages.spec.ts",
    "tests/morocco-projection.spec.ts",
    "tests/navbar-responsive.spec.ts",
    "tests/navbar-scroll-behavior.spec.ts",
    "tests/offline-online-t11.spec.ts",
    "tests/one-texture-every-page-t3.spec.ts",
    "tests/page-texture-seam.spec.ts",
    "tests/photo-zoom.spec.ts",
    "tests/program-section.spec.ts",
    "tests/reactbits.spec.ts",
    "tests/search-experience.spec.ts",
    "tests/seo-ia-pages.spec.ts",
    "tests/seo-sitemap-robots-t6.spec.ts",
    "tests/single-site-texture-route-family.spec.ts",
    "tests/site-icons-manifest-t4.spec.ts",
    "tests/smooth-image-loading.spec.ts",
    "tests/texture-login-proof.spec.ts",
    "tests/texture-visibility.spec.ts",
    "tests/themed-loading-and-meta.spec.ts",
    "tests/toasts-overhaul.spec.ts",
    "tests/typography-regression.spec.ts",
    "tests/ui-responsive-stability.spec.ts",
    "tests/universal-texture-routes.spec.ts",
    "tests/universal-texture.spec.ts",
  ],
  visual: [
    "tests/admin-branches-matrix.spec.ts",
    "tests/auth-visual-matrix.spec.ts",
    "tests/branches-public-matrix.spec.ts",
    "tests/branches-sixty-matrix.spec.ts",
    "tests/gallery-page-matrix.spec.ts",
    "tests/hero-redesign-matrix.spec.ts",
    "tests/site-texture-route-matrix.spec.ts",
    "tests/t8-section-heading-matrix.spec.ts",
    "tests/task-set-04-closeout-screenshots.spec.ts",
    "tests/task1-stripes-and-contrast.spec.ts",
    "tests/theme-and-texture-verification.spec.ts",
  ],
};

SUITES.fast = [
  ...SUITES.unit,
  "tests/mobile-api-t1.spec.ts",
  "tests/oauth-google-verified-t3.spec.ts",
  "tests/public-chat-dot-only-t7.spec.ts",
  "tests/toasts-overhaul.spec.ts",
  "tests/notifications-friend-actions-t9.spec.ts",
  "tests/chat-send-queue-t10.spec.ts",
  "tests/offline-online-t11.spec.ts",
];

const [, , suiteName, ...extraArgs] = process.argv;

if (suiteName === "--check-coverage") {
  const disk = readdirSync(resolve(process.cwd(), "tests"))
    .filter((f) => f.endsWith(".spec.ts"))
    .map((f) => `tests/${f}`)
    .sort();
  const mapped = new Set(
    Object.entries(SUITES)
      .filter(([k]) => k !== "fast")
      .flatMap(([, list]) => list),
  );
  const missing = disk.filter((f) => !mapped.has(f));
  const extra = [...mapped].filter((f) => !disk.includes(f));
  if (missing.length || extra.length) {
    console.error("Coverage mismatch:", { missing, extra });
    process.exit(1);
  }
  console.log(`All ${disk.length} spec files are assigned to suites.`);
  process.exit(0);
}

const files = SUITES[suiteName];
if (!files) {
  console.error(`Unknown suite "${suiteName}". Available: ${Object.keys(SUITES).join(", ")}`);
  process.exit(1);
}

const args = ["playwright", "test", ...files, "--project=chromium", ...extraArgs];
const res = spawnSync("npx", args, {
  stdio: "inherit",
  env: {
    ...process.env,
    IHYAA_TEST_MODE: "1",
    PLAYWRIGHT_TEST: "1",
  },
});
process.exit(res.status ?? 1);
