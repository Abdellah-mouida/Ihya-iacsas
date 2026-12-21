import { expect, test } from "@playwright/test";

test.describe("21-T5: Redesigned Footer & Made by MDX attribution", () => {
  test.describe.configure({ timeout: 90_000 });

  test("renders 9-part responsive footer with plain-text Made by MDX in AR RTL and EN LTR without Soticy", async ({
    browser,
  }) => {
    for (const locale of ["ar", "en"] as const) {
      for (const width of [320, 768, 1440] as const) {
        const ctx = await browser.newContext({
          locale: locale === "ar" ? "ar-MA" : "en-US",
          viewport: { width, height: 900 },
        });
        try {
          const page = await ctx.newPage();
          await page.goto(locale === "en" ? "/en" : "/", { waitUntil: "domcontentloaded" });
          const footer = page.locator("footer");
          await footer.scrollIntoViewIfNeeded();
          await expect(footer).toBeVisible();

          // 1. Identity & description + 2-5 Navigation / Activities / Important / Legal + 6. Language + 7. Socials + 8. Copyright + 9. MDX
          const credit = footer.getByTestId("footer-developer-credit");
          await credit.scrollIntoViewIfNeeded();
          await expect(credit).toBeVisible();
          await expect(credit).toHaveText(locale === "ar" ? "صُنع بواسطة MDX" : "Made by MDX");

          // Must be plain text (no <a> link inside or wrapping credit)
          await expect(credit.locator("a")).toHaveCount(0);
          expect(await credit.evaluate((el) => Boolean(el.closest("a")))).toBe(false);

          // Arabic credit places MDX in <bdi dir="ltr">MDX</bdi>
          const bdi = credit.locator("bdi");
          await expect(bdi).toHaveAttribute("dir", "ltr");
          await expect(bdi).toHaveText("MDX");

          // Never contains legacy Soticy brand
          const bodyHtml = await page.locator("body").innerHTML();
          expect(bodyHtml).not.toMatch(/soticy/i);

          // Social links stay at exactly 3 external links
          await expect(footer.locator('a[target="_blank"]')).toHaveCount(3);

          // Copyright & Legal & Language switcher present
          await expect(footer.getByTestId("footer-copyright")).toBeVisible();
          await expect(footer.locator(`a[href="${locale === "en" ? "/en/terms" : "/terms"}"]`)).toBeVisible();
          await expect(footer.locator(`a[href="${locale === "en" ? "/en/privacy" : "/privacy"}"]`)).toBeVisible();
          await expect(footer.getByTestId("language-switcher-btn")).toBeVisible();

          // Zero horizontal overflow
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          expect(overflow, `Footer overflow in ${locale} at ${width}px`).toBe(false);
        } finally {
          await ctx.close();
        }
      }
    }
  });
});
