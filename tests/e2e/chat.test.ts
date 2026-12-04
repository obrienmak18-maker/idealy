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
    const diagnostics = {
      consoleErrors: [] as string[],
      failedRequests: [] as string[],
      pageErrors: [] as string[],
    };
    page.on("console", (message) => {
      if (message.type() === "error") {
        diagnostics.consoleErrors.push(message.text());
      }
    });
    page.on("pageerror", (error) => {
      diagnostics.pageErrors.push(error.message);
    });
    page.on("requestfailed", (request) => {
      const url = new URL(request.url());
      diagnostics.failedRequests.push(
        `${request.method()} ${url.pathname}: ${request.failure()?.errorText ?? "unknown failure"}`
      );
    });

    await page.goto("/", { waitUntil: "commit" });
    try {
      await expect(page.getByTestId("multimodal-input")).toHaveAttribute(
        "data-hydrated",
        "true"
      );
    } catch (error) {
      await test.info().attach("stop-test-browser-diagnostics", {
        body: JSON.stringify(diagnostics, null, 2),
        contentType: "application/json",
      });
      throw error;
    }

    await page
      .getByTestId("multimodal-input")
      .fill(
        "Build a responsive project dashboard with milestones and progress."
      );
    const chatRequestPromise = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname.endsWith("/api/chat")
    );
    await page.getByTestId("send-button").click();
    const chatRequest = await chatRequestPromise;

    const stopButton = page.getByTestId("stop-button");
    await expect(stopButton).toBeVisible({ timeout: 5000 });
    const abortedChatRequest = page.waitForEvent("requestfailed", {
      predicate: (request) => request === chatRequest,
      timeout: 5000,
    });
    // The composer tracks the live stream and can move while auto-scrolling.
    // Force only Playwright's stability check; this still dispatches a real
    // browser click and the following assertion verifies the request abort.
    await stopButton.click({ force: true });
    const failedRequest = await abortedChatRequest;
    expect(await failedRequest.failure()).toBeTruthy();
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
