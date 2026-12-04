import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const buildDateEnv =
    process.env.NEXT_PUBLIC_SITE_BUILD_DATE ||
    process.env.VERCEL_GIT_COMMIT_DATE;
  const parsedDate = buildDateEnv ? new Date(buildDateEnv) : null;
  const lastModified =
    parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate
      : new Date("2026-12-01T00:00:00.000Z");

  // The root URL canonically resolves to /welcome; include only that canonical
  // destination to avoid publishing duplicate homepage URLs.
  return [
    {
      changeFrequency: "weekly",
      lastModified,
      priority: 1.0,
      url: `${SITE_URL}/welcome`,
    },
    {
      changeFrequency: "weekly",
      lastModified,
      priority: 0.9,
      url: `${SITE_URL}/pricing`,
    },
    {
      changeFrequency: "weekly",
      lastModified,
      priority: 0.8,
      url: `${SITE_URL}/docs`,
    },
    {
      changeFrequency: "monthly",
      lastModified,
      priority: 0.7,
      url: `${SITE_URL}/about`,
    },
    {
      changeFrequency: "monthly",
      lastModified,
      priority: 0.6,
      url: `${SITE_URL}/support`,
    },
    {
      changeFrequency: "yearly",
      lastModified,
      priority: 0.4,
      url: `${SITE_URL}/terms`,
    },
    {
      changeFrequency: "yearly",
      lastModified,
      priority: 0.4,
      url: `${SITE_URL}/privacy`,
    },
    {
      changeFrequency: "yearly",
      lastModified,
      priority: 0.3,
      url: `${SITE_URL}/eula`,
    },
  ];
}
