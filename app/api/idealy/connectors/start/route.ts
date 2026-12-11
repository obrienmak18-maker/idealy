import { getSafeToken } from "@/lib/auth/session-token";

import { getIdealySupabaseFunctionUrl } from "@/lib/idealy/config";

const allowedProviders = new Set([
  "github",
  "canva",
  "figma",
  "google-drive",
  "google-cloud",
  "supabase",
  "notion",
  "slack",
  "shopify",
  "gitlab",
  "atlassian",
  "discord",
]);

export async function POST(request: Request) {
  const token = await getSafeToken(request);

  const accessToken =
    typeof token?.supabaseAccessToken === "string"
      ? token.supabaseAccessToken
      : null;
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();

  if (!accessToken || !anonKey) {
    return Response.json(
      { error: "An authenticated Idealy session is required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    provider?: unknown;
    shop?: unknown;
  } | null;
  const requestedProvider =
    typeof body?.provider === "string"
      ? body.provider.trim().toLowerCase()
      : "";
  // The catalog uses "google" while the OAuth Edge Function's provider
  // contract is "google-drive". Normalize the alias at this boundary.
  const provider =
    requestedProvider === "google" ? "google-drive" : requestedProvider;

  if (!allowedProviders.has(provider)) {
    return Response.json(
      { error: "This OAuth connector is not available." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const suppliedOrigin = request.headers.get("origin");
  const returnOrigin = suppliedOrigin || new URL(request.url).origin;

  const response = await fetch(
    getIdealySupabaseFunctionUrl("integration-connect"),
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        provider,
        returnOrigin,
        ...(typeof body?.shop === "string" ? { shop: body.shop } : {}),
      }),
      cache: "no-store",
    }
  ).catch(() => null);

  const payload = await response?.json().catch(() => null);
  if (!response?.ok) {
    return Response.json(
      { error: payload?.error ?? "Connexion indisponible." },
      {
        status: response?.status ?? 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  return Response.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
