import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticate } from "../_shared/auth.ts";
import { corsResponse, optionsResponse } from "../_shared/cors.ts";

function encodeBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function sha256(value: string): Promise<string> {
  return encodeBase64Url(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  );
}

function randomString(byteLength = 48) {
  return encodeBase64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

function isTrustedReturnOrigin(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 500) return false;
  const candidate = value.trim();
  if (!candidate) return false;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return false;
  }
  if (parsed.origin !== candidate || parsed.username || parsed.password || parsed.pathname !== "/" && parsed.pathname !== "") {
    return false;
  }
  if (parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname)) return true;
  if (parsed.protocol !== "https:") return false;

  const configured = [
    Deno.env.get("IDEALY_ALLOWED_ORIGINS") ?? "",
    Deno.env.get("APP_ORIGIN") ?? "",
    Deno.env.get("APP_URL") ?? "",
    Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "",
    Deno.env.get("URL") ?? "",
  ].flatMap((item) => item.split(","))
    .map((item) => item.trim().replace(/\/$/, ""))
    .filter(Boolean);
  if (configured.some((item) => {
    try { return new URL(item).origin === parsed.origin; } catch { return false; }
  })) return true;

  const hostname = parsed.hostname.toLowerCase();
  return hostname === "idealy.app" ||
    hostname === "idealy-ai.vercel.app" ||
    hostname === "idealy-ai.netlify.app" ||
    (hostname.startsWith("idealy-") && hostname.endsWith("-obrien-s-projects.vercel.app")) ||
    /^deploy-preview-\d+--idealy-ai\.netlify\.app$/.test(hostname);
}

function env(name: string) {
  return Deno.env.get(name)?.trim() ?? "";
}

function integrationEncryptionKeyReady() {
  const encoded = env("INTEGRATION_ENCRYPTION_KEY");
  if (!encoded) return false;
  try {
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return decoded.length === 32;
  } catch {
    return false;
  }
}

type ProviderConfig = {
  storageProvider: string;
  clientId: string;
  clientSecret: string;
  authorizationUrl: string;
  scopes: string;
  usePkce: boolean;
  requiresClientSecret?: boolean;
  extraParams?: Record<string, string>;
};

function getProviderConfig(provider: string): ProviderConfig | null {
  switch (provider) {
    case "github":
      return {
        storageProvider: "github",
        clientId: env("GITHUB_OAUTH_CLIENT_ID") || env("GITHUB_CLIENT_ID"),
        clientSecret: env("GITHUB_OAUTH_CLIENT_SECRET") || env("GITHUB_CLIENT_SECRET"),
        authorizationUrl: "https://github.com/login/oauth/authorize",
        scopes: "repo read:user", // scope: "repo read:user"
        usePkce: false,
      };
    case "canva":
      return {
        storageProvider: "canva",
        clientId: env("CANVA_CLIENT_ID"),
        clientSecret: env("CANVA_CLIENT_SECRET"),
        authorizationUrl: "https://www.canva.com/api/oauth/authorize",
        scopes: "design:meta:read design:content:read design:content:write asset:read asset:write profile:read",
        usePkce: true,
      };
    case "figma":
      return {
        storageProvider: "figma",
        clientId: env("FIGMA_CLIENT_ID"),
        clientSecret: env("FIGMA_CLIENT_SECRET"),
        authorizationUrl: "https://www.figma.com/oauth",
        scopes: "file_content:read,current_user:read",
        usePkce: true,
      };
    case "google-cloud":
      return {
        storageProvider: "google-cloud",
        clientId: env("GOOGLE_CLOUD_CLIENT_ID") || env("GOOGLE_OAUTH_CLIENT_ID") || env("GOOGLE_CLIENT_ID"),
        clientSecret: env("GOOGLE_CLOUD_CLIENT_SECRET") || env("GOOGLE_OAUTH_CLIENT_SECRET") || env("GOOGLE_CLIENT_SECRET"),
        authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        scopes: "openid email profile https://www.googleapis.com/auth/cloud-platform.read-only",
        usePkce: true,
        extraParams: { access_type: "offline", prompt: "consent" },
      };
    case "google-drive":
      return {
        storageProvider: "google",
        clientId: env("GOOGLE_OAUTH_CLIENT_ID") || env("GOOGLE_CLIENT_ID") || env("GOOGLE_CLOUD_CLIENT_ID"),
        clientSecret: env("GOOGLE_OAUTH_CLIENT_SECRET") || env("GOOGLE_CLIENT_SECRET") || env("GOOGLE_CLOUD_CLIENT_SECRET"),
        authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        scopes: "openid email profile https://www.googleapis.com/auth/drive.metadata.readonly",
        usePkce: true,
        extraParams: {
          access_type: "offline",
          prompt: "consent",
        },
      };
    case "notion":
      return {
        storageProvider: "notion",
        clientId: env("NOTION_CLIENT_ID"),
        clientSecret: env("NOTION_CLIENT_SECRET"),
        authorizationUrl: "https://api.notion.com/v1/oauth/authorize",
        scopes: "",
        usePkce: false,
        extraParams: { owner: "user" },
      };
    case "slack":
      return {
        storageProvider: "slack",
        clientId: env("SLACK_CLIENT_ID"),
        clientSecret: env("SLACK_CLIENT_SECRET"),
        authorizationUrl: "https://slack.com/oauth/v2/authorize",
        scopes: "",
        usePkce: false,
        extraParams: { user_scope: "channels:read,chat:write" },
      };
    case "vercel":
      return {
        storageProvider: "vercel",
        clientId: env("VERCEL_APP_CLIENT_ID") || env("NEXT_PUBLIC_VERCEL_APP_CLIENT_ID"),
        clientSecret: env("VERCEL_APP_CLIENT_SECRET"),
        authorizationUrl: "https://vercel.com/oauth/authorize",
        scopes: "openid email profile offline_access",
        usePkce: true,
      };
    case "supabase":
      return {
        storageProvider: "supabase",
        clientId: env("SUPABASE_CLIENT_ID"),
        clientSecret: env("SUPABASE_CLIENT_SECRET"),
        authorizationUrl: "https://api.supabase.com/v1/oauth/authorize",
        scopes: "",
        usePkce: true,
      };
    case "gitlab":
      return {
        storageProvider: "gitlab",
        clientId: env("GITLAB_CLIENT_ID"),
        clientSecret: env("GITLAB_CLIENT_SECRET") || env("GITLAB_SECRET_CLIENT"),
        authorizationUrl: "https://gitlab.com/oauth/authorize",
        scopes: "read_api read_user",
        usePkce: true,
      };
    case "atlassian":
      return {
        storageProvider: "atlassian",
        clientId: env("ATLASSIAN_CLIENT_ID"),
        clientSecret: env("ATLASSIAN_CLIENT_SECRET"),
        authorizationUrl: "https://auth.atlassian.com/authorize",
        scopes: "read:jira-work read:me offline_access",
        usePkce: false,
        extraParams: { audience: "api.atlassian.com", prompt: "consent" },
      };
    case "discord":
      return {
        storageProvider: "discord",
        clientId: env("DISCORD_CLIENT_ID"),
        clientSecret: env("DISCORD_CLIENT_SECRET"),
        authorizationUrl: "https://discord.com/oauth2/authorize",
        scopes: "identify guilds",
        usePkce: true,
        // Discord supports public OAuth clients when authorization-code PKCE is used.
        requiresClientSecret: false,
      };
    case "shopify":
      return {
        storageProvider: "shopify",
        clientId: env("SHOPIFY_CLIENT_ID"),
        clientSecret: env("SHOPIFY_CLIENT_SECRET"),
        authorizationUrl: "https://{shop}/admin/oauth/authorize",
        scopes: "read_products",
        usePkce: false,
      };
    default:
      return null;
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return optionsResponse(request);
  if (request.method !== "POST") {
    return corsResponse({ error: "Method not allowed" }, 405, request);
  }

  const auth = await authenticate(request);
  if ("error" in auth) {
    return corsResponse({ error: auth.error }, auth.status, request);
  }

  const body = await request.json().catch(() => null) as { provider?: unknown; returnOrigin?: unknown; shop?: unknown } | null;
  const requestedProvider =
    typeof body?.provider === "string" ? body.provider.trim().toLowerCase() : "github";

  const config = getProviderConfig(requestedProvider);
  if (!config) {
    return corsResponse({ error: "Connector OAuth is not configured for this provider." }, 404, request);
  }

  const supabaseUrl = env("SUPABASE_URL");
  const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return corsResponse(
      { error: "Le service de connexion est indisponible. Aucune clé secrète ne doit être saisie dans l’application." },
      503,
      request,
    );
  }
  if (!integrationEncryptionKeyReady()) {
    return corsResponse(
      { error: "La configuration de chiffrement des connexions OAuth est incomplète dans les secrets Supabase Edge : INTEGRATION_ENCRYPTION_KEY doit décoder en exactement 32 octets." },
      503,
      request,
    );
  }
  const shopDomain = typeof body?.shop === "string" ? body.shop.trim().toLowerCase() : "";
  if (requestedProvider === "shopify" && !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shopDomain)) {
    return corsResponse({ error: "Enter a valid Shopify store address to continue." }, 400, request);
  }
  if (!config.clientId || (config.requiresClientSecret !== false && !config.clientSecret)) {
    return corsResponse(
      { error: "La connexion " + requestedProvider + " n’est pas encore configurée côté serveur Idealy. L’utilisateur n’a pas besoin de fournir de clé API." },
      503,
      request,
    );
  }

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey);
    const state = randomString(48);
    const stateHash = await sha256(state);
    const redirectUri = `${supabaseUrl}/functions/v1/integration-callback`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const codeVerifier = config.usePkce ? randomString(64) : null;
    const codeChallenge = codeVerifier ? await sha256(codeVerifier) : null;

    const { error: insertError } = await admin
      .from("integration_oauth_states")
      .insert({
        user_id: auth.user.id,
        provider: config.storageProvider,
        state_hash: stateHash,
        redirect_uri: redirectUri,
        expires_at: expiresAt,
        metadata: {
          requested_provider: requestedProvider,
          ...(requestedProvider === "shopify" ? { shop_domain: shopDomain } : {}),
          code_verifier: codeVerifier,
          code_challenge: codeChallenge,
          ...(isTrustedReturnOrigin(body?.returnOrigin)
            ? { return_origin: body.returnOrigin }
            : {}),
        },
      });

    if (insertError) {
      console.error("integration-connect state insert failed", insertError);
      return corsResponse({ error: "Unable to start connector connection." }, 500, request);
    }

    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      state,
    });

    if (config.scopes) params.set(
      requestedProvider === "figma" ? "scope" : "scope",
      config.scopes,
    );

    for (const [key, value] of Object.entries(config.extraParams ?? {})) {
      params.set(key, value);
    }

    if (codeChallenge) {
      params.set("code_challenge", codeChallenge);
      params.set("code_challenge_method", "S256");
    }

    const authorizationUrl = config.authorizationUrl.replace("{shop}", shopDomain);
    return corsResponse(
      {
        provider: requestedProvider,
        url: `${authorizationUrl}?${params.toString()}`,
        expiresAt,
      },
      200,
      request,
    );
  } catch (error) {
    console.error("integration-connect failed", error);
    return corsResponse({ error: "Unable to start connector OAuth." }, 500, request);
  }
});
