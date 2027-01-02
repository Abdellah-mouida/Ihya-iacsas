import { defineConfig, devices, chromium } from "@playwright/test";
import dotenv from "dotenv";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Load .env.local first if it exists, to ensure dev database and environment vars are active in tests
dotenv.config({ path: resolve(process.cwd(), ".env.local") });
dotenv.config({ path: resolve(process.cwd(), ".env") });
process.env.IHYAA_TEST_MODE ??= "1";
process.env.PLAYWRIGHT_TEST ??= "1";

const outputDir = mkdtempSync(join(tmpdir(), "ihyaa-playwright-"));
process.on("exit", () => {
  rmSync(outputDir, { recursive: true, force: true });
  for (const directory of ["evidence", "test-results", "playwright-report", "blob-report"]) {
    rmSync(resolve(process.cwd(), directory), { recursive: true, force: true });
  }
});

const chromiumExecutablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (existsSync(chromium.executablePath())
    ? undefined
    : ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"].find((p) =>
        existsSync(p),
      ));

export default defineConfig({
  testDir: "./tests",
  testIgnore: ["**/trash/**"],
  outputDir,
  globalTeardown: "./tests/global-teardown.mjs",
  timeout: 30_000,
  workers: 1,
  use: {
    baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL ?? "http://localhost:3000",
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: process.env.PLAYWRIGHT_TEST_BASE_URL
    ? undefined
    : {
        command: "npm run start",
        port: 3000,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
        env: {
          ...process.env,
          IHYAA_TEST_MODE: "1",
          PLAYWRIGHT_TEST: "1",
        },
      },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(chromiumExecutablePath
          ? { launchOptions: { executablePath: chromiumExecutablePath } }
          : {}),
      },
    },
    {
      name: "firefox-about",
      testMatch: "**/about-composition.spec.ts",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "webkit-about",
      testMatch: "**/about-composition.spec.ts",
      use: { ...devices["Desktop Safari"] },
    },
  ],
});
