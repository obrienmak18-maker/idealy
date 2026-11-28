import { expect, test } from "@playwright/test";

test.describe("Chat Page", () => {
  test("home page loads with input field", async ({ page }) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );
    await expect(page.getByTestId("multimodal-input")).toBeVisible();
  });

  test("chat page hydrates without React hydration warnings", async ({
    page,
  }) => {
    const hydrationErrors: string[] = [];
    const isHydrationError = (message: string) =>
      /hydration|did not match|server rendered html/i.test(message);

    page.on("console", (message) => {
      if (message.type() === "error" && isHydrationError(message.text())) {
        hydrationErrors.push(message.text());
      }
    });
    page.on("pageerror", (error) => {
      if (isHydrationError(error.message)) {
        hydrationErrors.push(error.message);
      }
    });

    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );
    expect(hydrationErrors).toEqual([]);
  });

  test("can type in the input field", async ({ page }) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );
    const input = page.getByTestId("multimodal-input");
    await input.fill("Hello world");
    await expect(input).toHaveValue("Hello world");
  });

  test("submit button is visible", async ({ page }) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );
    await expect(page.getByTestId("send-button")).toBeVisible();
  });

  test("suggested actions are visible on empty chat", async ({ page }) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );
    const suggestions = page.locator("[data-testid='suggested-actions']");
    await expect(suggestions).toBeVisible();
  });

  test("can stop generation with stop button", async ({ page }) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );

    await page.getByTestId("multimodal-input").fill("Hello");
    await page.getByTestId("send-button").click();

    const stopButton = page.getByTestId("stop-button");
    await expect(stopButton).toBeVisible({ timeout: 5000 });
    const abortedChatRequest = page.waitForEvent(
      "requestfailed",
      (request) =>
        request.url().includes("/api/chat") &&
        Boolean(request.failure()?.errorText)
    );
    await stopButton.click();
    await abortedChatRequest;
    await expect(page.getByTestId("send-button")).toBeVisible();
  });
});

test.describe("Chat Input Features", () => {
  test("input clears after sending", async ({ page }) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );
    const input = page.getByTestId("multimodal-input");
    await input.fill("Test message");
    await page.getByTestId("send-button").click();

    await expect(input).toHaveValue("");
  });

  test("input supports multiline text", async ({ page }) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
      "data-hydrated",
      "true"
    );
    const input = page.getByTestId("multimodal-input");
    await input.fill("Line 1\nLine 2\nLine 3");
    await expect(input).toHaveValue("Line 1\nLine 2\nLine 3");
  });
});
