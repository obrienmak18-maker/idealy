import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    host: SITE_URL,
    rules: [
      {
        allow: "/",
        disallow: ["/api/"],
        userAgent: ["Googlebot", "Bingbot", "OAI-SearchBot"],
      },
      {
        allow: "/",
        disallow: ["/api/"],
        userAgent: "*",
      },
      {
        disallow: "/",
        // GPTBot is the separate OpenAI training crawler, not the search crawler.
        // Search visibility remains available through OAI-SearchBot.
        userAgent: "GPTBot",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
