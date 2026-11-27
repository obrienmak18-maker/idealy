/**
 * Keep the unauthenticated Studio preview available to local development tools
 * without shipping an auth-gate bypass in production builds.
 */
export function isStudioPreviewAllowed(
  search: string,
  isDevelopment: boolean
): boolean {
  return isDevelopment && new URLSearchParams(search).has("studio_preview");
}
