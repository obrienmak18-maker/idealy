import { createClient } from "@supabase/supabase-js";
import { getSafeToken } from "@/lib/auth/session-token";
import { getIdealySupabaseFunctionUrl } from "@/lib/idealy/config";

function noStore() {
  return { "Cache-Control": "no-store" };
}

const CONNECTOR_PROVIDERS = [
  "github",
  "canva",
  "figma",
  "google-drive",
  "notion",
  "slack",
  "vercel",
  "stripe",
  "supabase",
  "google-cloud",
  "postgres",
  "exa",
  "fal",
  "pexels",
] as const;

const NON_OAUTH_PROVIDERS = new Set([
  "stripe",
  "supabase",
  "google-cloud",
  "postgres",
  "exa",
  "fal",
  "pexels",
]);

function canonicalProvider(provider: string) {
  return provider === "google" ? "google-drive" : provider;
}

function getSupabaseAdmin() {
  const url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || !serviceKey) {
    return null;
  }
  return createClient(url, serviceKey);
}

function hasEnvironmentValue(...names: string[]) {
  return names.some((name) => Boolean(process.env[name]?.trim()));
}

function isEncryptionKeyReady() {
  const encoded = process.env.INTEGRATION_ENCRYPTION_KEY?.trim() ?? "";
  if (!encoded) {
    return false;
  }
  try {
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    return Buffer.from(normalized, "base64").byteLength === 32;
  } catch {
    return false;
  }
}

function isProviderServerReady(provider: string) {
  const canonical = canonicalProvider(provider);
  if (canonical === "stripe") {
    return hasEnvironmentValue("STRIPE_SECRET_KEY");
  }
  if (canonical === "supabase") {
    return Boolean(
      process.env.SUPABASE_URL?.trim() &&
        process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    );
  }
  if (canonical === "exa") {
    return hasEnvironmentValue("EXA_API_KEY");
  }
  if (canonical === "fal") {
    return hasEnvironmentValue("FAL_KEY", "FAL_AI_API_KEY");
  }
  if (canonical === "pexels") {
    return hasEnvironmentValue("PEXELS_API_KEY");
  }
  if (canonical === "postgres") {
    return hasEnvironmentValue("DATABASE_URL");
  }
  if (canonical === "google-cloud") {
    return hasEnvironmentValue("GOOGLE_APPLICATION_CREDENTIALS");
  }

  const storageReady = Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() &&
      isEncryptionKeyReady()
  );
  if (!storageReady) {
    return false;
  }
  switch (canonical) {
    case "github":
      return (
        hasEnvironmentValue("GITHUB_OAUTH_CLIENT_ID", "GITHUB_CLIENT_ID") &&
        hasEnvironmentValue(
          "GITHUB_OAUTH_CLIENT_SECRET",
          "GITHUB_CLIENT_SECRET"
        )
      );
    case "canva":
      return (
        hasEnvironmentValue("CANVA_CLIENT_ID") &&
        hasEnvironmentValue("CANVA_CLIENT_SECRET")
      );
    case "figma":
      return (
        hasEnvironmentValue("FIGMA_CLIENT_ID") &&
        hasEnvironmentValue("FIGMA_CLIENT_SECRET")
      );
    case "google-drive":
      return (
        hasEnvironmentValue(
          "GOOGLE_OAUTH_CLIENT_ID",
          "GOOGLE_CLIENT_ID",
          "GOOGLE_CLOUD_CLIENT_ID"
        ) &&
        hasEnvironmentValue(
          "GOOGLE_OAUTH_CLIENT_SECRET",
          "GOOGLE_CLIENT_SECRET",
          "GOOGLE_CLOUD_CLIENT_SECRET"
        )
      );
    case "notion":
      return (
        hasEnvironmentValue("NOTION_CLIENT_ID") &&
        hasEnvironmentValue("NOTION_CLIENT_SECRET")
      );
    case "slack":
      return (
        hasEnvironmentValue("SLACK_CLIENT_ID") &&
        hasEnvironmentValue("SLACK_CLIENT_SECRET")
      );
    case "vercel":
      return (
        hasEnvironmentValue(
          "VERCEL_APP_CLIENT_ID",
          "NEXT_PUBLIC_VERCEL_APP_CLIENT_ID"
        ) && hasEnvironmentValue("VERCEL_APP_CLIENT_SECRET")
      );
    default:
      return false;
  }
}

export async function GET(request: Request) {
  const token = await getSafeToken(request);
  const supabaseUserId =
    typeof token?.supabaseUserId === "string" && token.supabaseUserId.trim()
      ? token.supabaseUserId.trim()
      : null;
  const userId =
    typeof token?.id === "string" && token.id.trim()
      ? token.id.trim()
      : supabaseUserId;

  const accessToken =
    typeof token?.supabaseAccessToken === "string"
      ? token.supabaseAccessToken
      : null;

  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  const admin = supabaseUserId ? getSupabaseAdmin() : null;

  // Use the trusted user ID and server-only service role first. Supabase
  // access tokens can expire between requests and produce repeated 401s.
  if (accessToken && anonKey && !admin) {
    try {
      const response = await fetch(
        getIdealySupabaseFunctionUrl("integration-status"),
        {
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            apikey: anonKey,
            "Cache-Control": "no-cache",
            "Content-Type": "application/json",
          },
          method: "GET",
        }
      );

      if (response.ok) {
        const payload = await response.json().catch(() => null);
        if (payload) {
          const integrations = Array.isArray(payload.integrations)
            ? payload.integrations
            : [];
          const knownProviders = new Set(
            integrations.map((item: { provider?: string }) => item.provider)
          );
          const supplements = CONNECTOR_PROVIDERS.filter(
            (provider) => !knownProviders.has(provider)
          ).map((provider) => {
            const serverReady = isProviderServerReady(provider);
            return {
              connectedAt: null,
              connectionType: NON_OAUTH_PROVIDERS.has(provider)
                ? "managed"
                : "oauth",
              displayName:
                provider === "google-drive" ? "Google Drive" : provider,
              expiresAt: null,
              metadata: {},
              provider,
              serverReady,
              status: serverReady
                ? NON_OAUTH_PROVIDERS.has(provider)
                  ? "available"
                  : "disconnected"
                : "configuration_required",
            };
          });
          return Response.json(
            { ...payload, integrations: [...integrations, ...supplements] },
            {
              headers: noStore(),
              status: 200,
            }
          );
        }
      }
    } catch {
      // Fallback to direct DB query below
    }
  }

  // Fall back to the Edge Function only if the server-side user lookup is not
  // configured; the query below is always scoped to the authenticated user.
  if (supabaseUserId && admin) {
    try {
      const { data, error } = await admin
        .from("user_integrations")
        .select(
          "provider, connection_type, display_name, status, last_verified_at, expires_at, updated_at, metadata"
        )
        .eq("user_id", supabaseUserId)
        .order("updated_at", { ascending: false });

      if (!error && data) {
        // The query is newest-first. Keep the newest record for each
        // provider so stale duplicate rows cannot overwrite a live link.
        const byProvider = new Map<string, (typeof data)[number]>();
        for (const item of data) {
          const provider = canonicalProvider(item.provider);
          if (!byProvider.has(provider)) {
            byProvider.set(provider, item);
          }
        }

        return Response.json(
          {
            integrations: CONNECTOR_PROVIDERS.map((provider) => {
              const item = byProvider.get(provider);
              if (!item) {
                return {
                  connectedAt: null,
                  connectionType: NON_OAUTH_PROVIDERS.has(provider)
                    ? "managed"
                    : "oauth",
                  displayName:
                    provider === "google-drive" ? "Google Drive" : provider,
                  expiresAt: null,
                  metadata: {},
                  provider,
                  serverReady: isProviderServerReady(provider),
                  status: isProviderServerReady(provider)
                    ? NON_OAUTH_PROVIDERS.has(provider)
                      ? "available"
                      : "disconnected"
                    : "configuration_required",
                };
              }

              const expiresAt = item.expires_at ?? null;
              const expiryTime = expiresAt ? Date.parse(expiresAt) : Number.NaN;
              const expired =
                Number.isFinite(expiryTime) && expiryTime <= Date.now();
              return {
                connectedAt: item.last_verified_at ?? item.updated_at ?? null,
                connectionType: item.connection_type ?? "unknown",
                displayName: item.display_name ?? provider,
                expiresAt,
                metadata: item.metadata ?? {},
                provider,
                serverReady: isProviderServerReady(provider),
                status: expired ? "expired" : (item.status ?? "unknown"),
              };
            }),
          },
          { headers: noStore(), status: 200 }
        );
      }
    } catch {
      // Continue to error return
    }
  }

  if (!userId && !accessToken) {
    return Response.json(
      { error: "Une session Idealy authentifiée est requise." },
      { headers: noStore(), status: 401 }
    );
  }

  return Response.json(
    { error: "Le statut des connecteurs est momentanément indisponible." },
    { headers: noStore(), status: 503 }
  );
}
