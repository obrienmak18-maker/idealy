import { createClient } from "@supabase/supabase-js";
import { getSafeToken } from "@/lib/auth/session-token";
import { getIdealySupabaseFunctionUrl } from "@/lib/idealy/config";
import { getConnectorDefinition } from "@/lib/idealy/connectors";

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
  "google-cloud",
  "shopify",
  "gitlab",
  "atlassian",
  "discord",
  "stitch",
  "stripe",
  "supabase",
  "postgres",
  "exa",
  "fal",
  "pexels",
] as const;

const NON_OAUTH_PROVIDERS = new Set([
  "stripe",
  "postgres",
  "exa",
  "fal",
  "pexels",
  "stitch",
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

function isProviderServerReady(provider: string) {
  const canonical = canonicalProvider(provider);
  // Supabase Edge owns readiness for connectors executed in that runtime.
  // Vercel variables cannot prove that Edge secrets are configured.
  if (getConnectorDefinition(canonical)?.runtime === "supabase-edge") {
    return false;
  }
  // Integration token encryption happens inside Supabase Edge Functions.
  // This route only reads the user-scoped connection status and must not
  // require the Edge Function's encryption key from the Vercel environment.
  const storageReady = Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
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
    case "google-cloud":
      return (
        hasEnvironmentValue(
          "GOOGLE_CLOUD_CLIENT_ID",
          "GOOGLE_OAUTH_CLIENT_ID",
          "GOOGLE_CLIENT_ID"
        ) &&
        hasEnvironmentValue(
          "GOOGLE_CLOUD_CLIENT_SECRET",
          "GOOGLE_OAUTH_CLIENT_SECRET",
          "GOOGLE_CLIENT_SECRET"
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
    case "supabase":
      return (
        hasEnvironmentValue("SUPABASE_CLIENT_ID") &&
        hasEnvironmentValue("SUPABASE_CLIENT_SECRET")
      );
    case "shopify":
      return (
        hasEnvironmentValue("SHOPIFY_CLIENT_ID") &&
        hasEnvironmentValue("SHOPIFY_CLIENT_SECRET")
      );
    case "gitlab":
      return (
        hasEnvironmentValue("GITLAB_CLIENT_ID") &&
        hasEnvironmentValue("GITLAB_CLIENT_SECRET", "GITLAB_SECRET_CLIENT")
      );
    case "atlassian":
      return (
        hasEnvironmentValue("ATLASSIAN_CLIENT_ID") &&
        hasEnvironmentValue("ATLASSIAN_CLIENT_SECRET")
      );
    case "discord":
      return hasEnvironmentValue("DISCORD_CLIENT_ID");
    case "stitch":
      return hasEnvironmentValue("STITCH_API_KEY");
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

  // Ask the Edge Function first because it owns connector OAuth and API-key
  // secrets. The service-role client is a database fallback, not the source
  // of truth for secrets configured in Supabase Edge.
  if (accessToken && anonKey) {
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
          const reconciledIntegrations = integrations.map(
            (item: {
              provider?: string;
              serverReady?: boolean;
              status?: string;
            }) => {
              const provider =
                typeof item.provider === "string"
                  ? canonicalProvider(item.provider)
                  : "";
              if (
                !provider ||
                item.serverReady === true ||
                getConnectorDefinition(provider)?.runtime === "supabase-edge" ||
                !isProviderServerReady(provider)
              ) {
                return item;
              }

              return {
                ...item,
                serverReady: true,
                status:
                  item.status === "expired"
                    ? "expired"
                    : NON_OAUTH_PROVIDERS.has(provider)
                      ? "available"
                      : "disconnected",
              };
            }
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
            {
              ...payload,
              integrations: [...reconciledIntegrations, ...supplements],
            },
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

  // If the Edge Function cannot answer, the server-side lookup remains scoped
  // to the authenticated Supabase user.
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
