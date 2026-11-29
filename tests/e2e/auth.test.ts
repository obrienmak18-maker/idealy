import { expect, test } from "@playwright/test";

test.describe("Authentication Pages", () => {
  async function setLocale(
    page: import("@playwright/test").Page,
    locale: "en" | "fr"
  ) {
    await page.context().addCookies([
        {
          domain: "localhost",
          name: "NEXT_LOCALE",
          path: "/",
          value: locale,
        },
      ]);
  }

  test("login page renders correctly", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { exact: true, name: "Welcome back" })
    ).toBeVisible();
    await expect(page.getByRole("link", { exact: true, name: "Back to Idealy" })).toBeVisible();
    await expect(
      page.getByText("AI can make mistakes. Verify important information before acting.")
    ).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    const passwordInput = page.locator('input[name="password"]');
    await expect(passwordInput).toBeVisible();
    await expect(passwordInput).toHaveAttribute("type", "password");
    await expect(
      page.getByRole("button", { exact: true, name: "Sign in" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { exact: true, name: "Create an account" })
    ).toBeVisible();
  });

  test("public language choice survives refresh and updates page metadata", async ({ page }) => {
    await page.goto("/welcome");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.getByRole("button", { exact: true, name: "fr" }).click();
    await page.reload();

    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page).toHaveTitle(/Passez de l’idée à un projet \| Idealy/);
    await expect(
      page.locator('meta[name="description"]')
    ).toHaveAttribute("content", /Idealy vous aide à clarifier une idée/);
    await expect(page.getByText("Inclus sans carte bancaire").first()).toBeVisible();
  });

  test("French authentication pages use translated copy and stay private", async ({ page }) => {
    await setLocale(page, "fr");
    const loginResponse = await page.goto("/login");

    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(
      page.getByRole("heading", { exact: true, name: "Bon retour sur Idealy" })
    ).toBeVisible();
    await expect(page.getByRole("link", { exact: true, name: "Retour à Idealy" })).toBeVisible();
    await expect(
      page.getByText("L’IA peut se tromper. Vérifiez les informations importantes avant d’agir.")
    ).toBeVisible();
    await expect(
      page.getByText("Retrouvez vos workspaces et poursuivez vos développements.")
    ).toBeVisible();
    await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
    await expect(page.getByLabel("Mot de passe")).toBeVisible();
    await expect(
      page.getByRole("button", { exact: true, name: "Se connecter" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { exact: true, name: "Créer mon compte" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { exact: true, name: "Google" })
    ).toBeVisible();
    await expect(page.getByText("auth.googleButton", { exact: true })).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/
    );
    expect(loginResponse?.headers()["x-robots-tag"]).toMatch(/noindex/i);

    await page.goto("/register");
    await expect(
      page.getByRole("heading", { exact: true, name: "Créez votre espace Idealy" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { exact: true, name: "Google" })
    ).toBeVisible();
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
    await expect(
      page.getByRole("button", { exact: true, name: "Show password" })
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", {
        name: "I accept the terms of service and privacy policy.",
      })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { exact: true, name: "terms of service" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { exact: true, name: "privacy policy" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { exact: true, name: "Create account" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { exact: true, name: "Sign in" })
    ).toBeVisible();
  });

  test("can navigate from login to register", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/login");
    await page
      .getByRole("link", { exact: true, name: "Create an account" })
      .click();
    await expect(page).toHaveURL("/register");
  });

  test("can navigate from register to login", async ({ page }) => {
    await setLocale(page, "en");
    await page.goto("/register");
    await page.getByRole("link", { exact: true, name: "Sign in" }).click();
    await expect(page).toHaveURL("/login");
  });

  test("shows a visible error when Google redirects back without a credential", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem("idealy:google-redirect-pending", "1");
    });

    await setLocale(page, "fr");
    await page.goto("/login");

    await expect(
      page
        .getByRole("alert")
        .filter({
          hasText: "Google n’a pas terminé la connexion.",
        })
        .first()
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
