import { authenticate } from '../_shared/auth.ts';
import { corsResponse, optionsResponse } from '../_shared/cors.ts';

function canonicalProvider(provider: string) {
  return provider === 'google' ? 'google-drive' : provider;
}

const managedProviders = new Set([
  "stripe",
  "postgres",
  "exa",
  "fal",
  "pexels",
  "stitch",
]);

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return optionsResponse(request);
  if (request.method !== 'GET' && request.method !== 'POST') return corsResponse({ error: 'Method not allowed' }, 405, request);

  const auth = await authenticate(request);
  if ('error' in auth) return corsResponse({ error: auth.error }, auth.status, request);

  const { data, error } = await auth.supabase
    .from('user_integrations')
    .select('provider, connection_type, display_name, status, last_verified_at, expires_at, updated_at, metadata')
    .eq('user_id', auth.user.id)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('integration-status failed', error.message);
    return corsResponse({ error: 'Unable to read connector status.' }, 500, request);
  }

  const now = Date.now();
  const hasEnv = (...names: string[]) =>
    names.some((name) => Boolean(Deno.env.get(name)?.trim()));
  const encryptionKeyReady = () => {
    const encoded = Deno.env.get("INTEGRATION_ENCRYPTION_KEY")?.trim() ?? "";
    if (!encoded) return false;
    try {
      const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
      const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
      return decoded.length === 32;
    } catch {
      return false;
    }
  };
  // Return missing variable NAMES only. Never expose environment values or credentials.
  const missingRequirements = (provider: string): string[] => {
    const missing: string[] = [];
    const requireOneOf = (...names: string[]) => {
      if (!hasEnv(...names)) missing.push(names.join(" or "));
    };
    const requireExact = (name: string) => {
      if (!hasEnv(name)) missing.push(name);
    };
    const oauthProviders = new Set([
      "github", "canva", "figma", "google", "google-drive", "google-cloud",
      "notion", "slack", "vercel", "supabase", "shopify", "gitlab", "atlassian", "discord",
    ]);

    if (oauthProviders.has(provider)) {
      requireExact("SUPABASE_URL");
      requireExact("SUPABASE_SERVICE_ROLE_KEY");
      if (!encryptionKeyReady()) missing.push("INTEGRATION_ENCRYPTION_KEY (base64/base64url, 32 bytes)");
    }

    switch (provider) {
      case "github":
        requireOneOf("GITHUB_OAUTH_CLIENT_ID", "GITHUB_CLIENT_ID");
        requireOneOf("GITHUB_OAUTH_CLIENT_SECRET", "GITHUB_CLIENT_SECRET");
        break;
      case "canva":
        requireExact("CANVA_CLIENT_ID");
        requireExact("CANVA_CLIENT_SECRET");
        break;
      case "figma":
        requireExact("FIGMA_CLIENT_ID");
        requireExact("FIGMA_CLIENT_SECRET");
        break;
      case "google":
      case "google-drive":
        requireOneOf("GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_CLIENT_ID", "GOOGLE_CLOUD_CLIENT_ID");
        requireOneOf("GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET", "GOOGLE_CLOUD_CLIENT_SECRET");
        break;
      case "google-cloud":
        requireOneOf("GOOGLE_CLOUD_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_CLIENT_ID");
        requireOneOf("GOOGLE_CLOUD_CLIENT_SECRET", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET");
        break;
      case "notion":
        requireExact("NOTION_CLIENT_ID");
        requireExact("NOTION_CLIENT_SECRET");
        break;
      case "slack":
        requireExact("SLACK_CLIENT_ID");
        requireExact("SLACK_CLIENT_SECRET");
        break;
      case "vercel":
        requireOneOf("VERCEL_APP_CLIENT_ID", "NEXT_PUBLIC_VERCEL_APP_CLIENT_ID");
        requireExact("VERCEL_APP_CLIENT_SECRET");
        break;
      case "supabase":
        requireExact("SUPABASE_CLIENT_ID");
        requireExact("SUPABASE_CLIENT_SECRET");
        break;
      case "shopify":
        requireExact("SHOPIFY_CLIENT_ID");
        requireExact("SHOPIFY_CLIENT_SECRET");
        break;
      case "gitlab":
        requireExact("GITLAB_CLIENT_ID");
        requireOneOf("GITLAB_CLIENT_SECRET", "GITLAB_SECRET_CLIENT");
        break;
      case "atlassian":
        requireExact("ATLASSIAN_CLIENT_ID");
        requireExact("ATLASSIAN_CLIENT_SECRET");
        break;
      case "discord":
        // Discord's public OAuth client uses PKCE and does not need a client secret.
        requireExact("DISCORD_CLIENT_ID");
        break;
      case "stitch":
        requireExact("STITCH_API_KEY");
        break;
      case "stripe":
        requireExact("STRIPE_SECRET_KEY");
        break;
      case "exa":
        requireOneOf("EXA_API_KEY", "EXA_AI_API_KEY");
        break;
      case "fal":
        requireOneOf("FAL_KEY", "FAL_AI_API_KEY", "FAL_API_KEY");
        break;
      case "pexels":
        requireExact("PEXELS_API_KEY");
        break;
      default:
        missing.push("Provider not enabled in integration-status");
    }
    return [...new Set(missing)];
  };
  const providerServerReady = (provider: string) =>
    missingRequirements(provider).length === 0;

  const result = new Map<string, {
    displayName: string;
    connectionType: string;
    status: string;
    connectedAt: string | null;
    expiresAt: string | null;
    metadata: Record<string, unknown>;
    serverReady: boolean;
    missingRequirements: string[];
  }>();

  for (const integration of data ?? []) {
    const canonical = canonicalProvider(integration.provider);
    // Results are ordered newest-first. Preserve the newest row when a user
    // has legacy duplicates for the same provider.
    if (result.has(canonical)) continue;
    const missing = missingRequirements(canonical);
    const serverReady = missing.length === 0;
    const expiresAt = integration.expires_at ?? null;
    const expired =
      Boolean(expiresAt) &&
      Number.isFinite(Date.parse(expiresAt)) &&
      Date.parse(expiresAt) <= now;

    result.set(canonical, {
      displayName: integration.display_name ?? integration.provider,
      connectionType: integration.connection_type ?? "unknown",
      status: expired ? "expired" : integration.status ?? "unknown",
      connectedAt: integration.last_verified_at ?? integration.updated_at ?? null,
      expiresAt,
      metadata: integration.metadata ?? {},
      serverReady,
      missingRequirements: missing,
    });
  }

  for (const provider of [
    "github", "canva", "figma", "google", "notion", "slack", "vercel", "google-cloud",
    "supabase", "shopify", "gitlab", "atlassian", "discord", "stitch",
    "stripe", "postgres", "exa", "fal", "pexels",
  ]) {
    const canonical = canonicalProvider(provider);
    if (result.has(canonical)) continue;
    const missing = missingRequirements(canonical);
    const serverReady = missing.length === 0;
    result.set(canonical, {
      displayName: canonical,
      connectionType: managedProviders.has(canonical) ? "managed" : "oauth",
      status: serverReady
        ? managedProviders.has(canonical)
          ? "available"
          : "disconnected"
        : "configuration_required",
      connectedAt: null,
      expiresAt: null,
      metadata: {},
      serverReady,
      missingRequirements: missing,
    });
  }

  return corsResponse({
    integrations: Array.from(result.entries()).map(([provider, value]) => ({
      provider,
      connectionType: value.connectionType,
      ...value,
    })),
  }, 200, request);
});
