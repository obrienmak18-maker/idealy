import { defineConfig, devices } from "@playwright/test";

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
import { config } from "dotenv";

config({
  path: ".env.local",
});

/* Use process.env.PORT by default and fallback to port 3000 */
const PORT = process.env.PORT || 3000;

/**
 * Set webServer.url and use.baseURL with the location
 * of the WebServer respecting the correct set port
 */
const baseURL = `http://localhost:${PORT}`;

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  expect: {
    // Cold WebKit tablet starts occasionally need longer to finish React's
    // first client commit in CI. Keep a bounded wait so readiness checks do
    // not report a false hydration failure while still failing a dead client.
    timeout: 20 * 1000,
  },
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Run tests in files in parallel */
  fullyParallel: true,

  /* Configure projects */
  projects: [
    {
      name: "Desktop Chrome",
      testMatch: /e2e\/.*.test.ts/,
      use: {
        ...devices["Desktop Chrome"],
      },
    },

    /* Test against mobile viewports. */
    {
      name: "Mobile Chrome",
      testMatch: /e2e\/.*.test.ts/,
      use: { ...devices["Pixel 5"] },
    },
    {
      name: "Mobile Safari",
      testMatch: /e2e\/.*.test.ts/,
      use: {
        ...devices["iPhone 12"],
        browserName: "webkit",
      },
    },
    {
      name: "Tablet",
      testMatch: /e2e\/.*.test.ts/,
      use: { ...devices["iPad Pro 11"] },
    },
  ],
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: "html",
  /* Retry on CI only */
  retries: process.env.CI && process.env.PLAYWRIGHT_NO_RETRIES !== "1" ? 1 : 0,
  testDir: "./tests",

  /* Keep failed UI checks quick enough to diagnose in CI. */
  timeout: 90 * 1000,
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    // Fail a broken locator quickly instead of spending the entire 60-second
    // test budget on every missing control.
    actionTimeout: 10 * 1000,
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,
    navigationTimeout: 45 * 1000,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: "retain-on-failure",
  },

  /* Run your local dev server before starting the tests */
  webServer: {
    command: process.platform === "win32" ? "pnpm.cmd dev" : "pnpm dev",
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
    url: `${baseURL}/ping`,
  },
  /* Limit workers to prevent browser crashes */
  workers: process.env.CI ? 2 : 2,
});
