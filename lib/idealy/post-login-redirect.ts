"use client";

import { getFirebaseBearerHeaders } from "@/lib/firebase/client";

export function extractSafeNextFromOnboardingUrl(
  onboardingUrl: string
): string {
  try {
    const parsed = new URL(onboardingUrl, "http://localhost");
    if (parsed.pathname !== "/onboarding") {
      return parsed.pathname.startsWith("/")
        ? `${parsed.pathname}${parsed.search}${parsed.hash}`
        : "/studio";
    }
    const next = parsed.searchParams.get("next");
    if (
      next &&
      next.startsWith("/") &&
      !next.startsWith("//") &&
      !next.startsWith("/onboarding")
    ) {
      return next;
    }
  } catch {
    // Fallback to workspace root on invalid URL input
  }
  return "/studio";
}

/**
 * Resolve the post-authentication destination without flashing `/onboarding`
 * when the returning user has already completed initial setup.
 */
export async function resolvePostAuthDestination(
  onboardingOrNextUrl: string,
  explicitFallbackDestination?: string
): Promise<string> {
  const destination =
    explicitFallbackDestination ??
    extractSafeNextFromOnboardingUrl(onboardingOrNextUrl);

  if (!onboardingOrNextUrl.startsWith("/onboarding")) {
    return onboardingOrNextUrl || "/studio";
  }

  try {
    const headers = await getFirebaseBearerHeaders();
    const response = await fetch("/api/idealy/profile/onboarding", {
      cache: "no-store",
      credentials: "same-origin",
      headers,
    });
    if (response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        onboardingCompleted?: unknown;
      } | null;
      if (payload?.onboardingCompleted === true) {
        return destination || "/studio";
      }
    }
  } catch {
    // Fall back to the onboarding gate, which also verifies completion server-side.
  }

  return onboardingOrNextUrl;
}
