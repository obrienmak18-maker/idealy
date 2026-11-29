import { expect, test } from "@playwright/test";
import { SITE_URL } from "../../lib/seo/site-url";

test.describe("Search visibility", () => {
  test("public welcome page is indexable and uses its canonical URL", async ({
    page,
  }) => {
    const response = await page.goto("/welcome");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Idealy/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow"
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/welcome`
    );
  });

  test("crawler policy and sitemap expose public canonical pages", async ({
    request,
  }) => {
    const [robotsResponse, sitemapResponse] = await Promise.all([
      request.get("/robots.txt"),
      request.get("/sitemap.xml"),
    ]);
    const robots = await robotsResponse.text();
    const sitemap = await sitemapResponse.text();

    expect(robotsResponse.status()).toBe(200);
    expect(robots).toContain("User-Agent: Googlebot");
    expect(robots).toContain("User-Agent: Bingbot");
    expect(robots).toContain("User-Agent: OAI-SearchBot");
    expect(robots).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
    expect(sitemapResponse.status()).toBe(200);
    expect(sitemap).toContain(`${SITE_URL}/welcome`);
    expect(sitemap).toContain(`${SITE_URL}/pricing`);
    expect(sitemap).not.toContain(`<loc>${SITE_URL}</loc>`);
  });

  test("Bing verification endpoint is public and returns XML", async ({
    request,
  }) => {
    const response = await request.get("/BingSiteAuth.xml", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/xml");
    expect(await response.text()).toContain("<users>");
  });
});
