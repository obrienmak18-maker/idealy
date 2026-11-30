import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  // The root URL canonically resolves to /welcome; include only that canonical
  // destination to avoid publishing duplicate homepage URLs.
  return [
    {
      changeFrequency: "weekly",
      lastModified: now,
      priority: 1.0,
      url: `${SITE_URL}/welcome`,
    },
    {
      changeFrequency: "weekly",
      lastModified: now,
      priority: 0.9,
      url: `${SITE_URL}/pricing`,
    },
    {
      changeFrequency: "weekly",
      lastModified: now,
      priority: 0.8,
      url: `${SITE_URL}/docs`,
    },
    {
      changeFrequency: "monthly",
      lastModified: now,
      priority: 0.7,
      url: `${SITE_URL}/about`,
    },
    {
      changeFrequency: "monthly",
      lastModified: now,
      priority: 0.6,
      url: `${SITE_URL}/support`,
    },
    {
      changeFrequency: "yearly",
      lastModified: now,
      priority: 0.4,
      url: `${SITE_URL}/terms`,
    },
    {
      changeFrequency: "yearly",
      lastModified: now,
      priority: 0.4,
      url: `${SITE_URL}/privacy`,
    },
    {
      changeFrequency: "yearly",
      lastModified: now,
      priority: 0.3,
      url: `${SITE_URL}/eula`,
    },
  ];
}
