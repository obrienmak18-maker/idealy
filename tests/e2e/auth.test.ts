import { expect, test } from "@playwright/test";

test.describe("Authentication Pages", () => {
  async function setLocale(page: import("@playwright/test").Page, locale: "en" | "fr") {
    await page.context().addCookies([
      { name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" },
    ]);
  }

  test("login page renders correctly", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome back", exact: true })
    ).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    const passwordInput = page.locator('input[name="password"]');
    await expect(passwordInput).toBeVisible();
    await expect(passwordInput).toHaveAttribute("type", "password");
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create an account", exact: true })).toBeVisible();
  });

  test("register page renders correctly", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/register");
    await expect(
      page.getByRole("heading", { name: "Create your Idealy workspace" })
    ).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    const passwordInput = page.locator('input[name="password"]');
    await expect(passwordInput).toBeVisible();
    await expect(passwordInput).toHaveAttribute("type", "password");
    await expect(page.getByRole("button", { name: "Show password", exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "I accept the terms of service and privacy policy." })).toBeVisible();
    await expect(page.getByRole("link", { name: "terms of service", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "privacy policy", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  });

  test("can navigate from login to register", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/login");
    await page.getByRole("link", { name: "Create an account", exact: true }).click();
    await expect(page).toHaveURL("/register");
  });

  test("can navigate from register to login", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/register");
    await page.getByRole("link", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL("/login");
  });

  test("shows a visible error when Google redirects back without a credential", async ({ page }) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem("idealy:google-redirect-pending", "1");
    });

    await setLocale(page, "fr");
    await page.goto("/login");

    await expect(
      page.getByRole("alert").filter({
        hasText: "Google n’a pas terminé la connexion.",
      }).first()
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.sessionStorage.getItem("idealy:google-redirect-pending")
        )
      )
      .toBeNull();
  });
});
