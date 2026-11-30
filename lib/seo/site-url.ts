const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const vercelProductionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();

/**
 * The single canonical origin for metadata, robots.txt and sitemap.xml.
 * Change NEXT_PUBLIC_SITE_URL when Idealy moves to its permanent domain.
 */
export const SITE_URL = (
  configuredSiteUrl ||
  (vercelProductionUrl
    ? `https://${vercelProductionUrl}`
    : "https://idealy-ai.vercel.app")
).replace(/\/$/, "");
