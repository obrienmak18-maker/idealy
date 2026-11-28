import { expect, test } from "@playwright/test";

test.describe("Authentication Pages", () => {
  async function setLocale(page: import("@playwright/test").Page, locale: "en" | "fr") {
    await page.context().addCookies([
      { name: "NEXT_LOCALE", value: locale, url: "http://localhost:3000" },
    ]);
  }

  test("login page renders correctly", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome back" })
    ).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Password" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
  });

  test("register page renders correctly", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/register");
    await expect(
      page.getByRole("heading", { name: "Create your Idealy workspace" })
    ).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Password" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  test("can navigate from login to register", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/login");
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL("/register");
  });

  test("can navigate from register to login", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/register");
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/login");
  });

  test("explains when the Google redirect returns without a credential", async ({ page }) => {
    await page.addInitScript(() => {
      try {
        window.sessionStorage.setItem("idealy.google.redirect.pending", "1");
      } catch {
        // The test still exercises the page even if browser storage is blocked.
      }
    });

    await setLocale(page, "fr");
    await page.goto("/login");

    await expect(
      page.getByRole("alert").filter({
        hasText: "Google n’a pas terminé la connexion. Réessayez ou utilisez votre adresse e-mail.",
      }).first()
    ).toBeVisible({ timeout: 10_000 });
  });
});
