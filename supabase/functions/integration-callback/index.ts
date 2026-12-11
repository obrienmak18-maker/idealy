import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encryptIntegrationToken } from "../_shared/integrationCrypto.ts";

// This callback runs inside Supabase, so Vercel/Netlify environment values
// must be mirrored as Supabase Edge Function secrets when using a custom domain.
// Never send users back to localhost from a production OAuth callback.
const APP_ORIGIN = (
  Deno.env.get("APP_ORIGIN")?.trim() ||
  Deno.env.get("APP_URL")?.trim() ||
  Deno.env.get("NEXT_PUBLIC_SITE_URL")?.trim() ||
  Deno.env.get("URL")?.trim() ||
  (Deno.env.get("VERCEL_PROJECT_PRODUCTION_URL")?.trim()
    ? "https://" + Deno.env.get("VERCEL_PROJECT_PRODUCTION_URL")!.trim()
    : "") ||
  (Deno.env.get("VERCEL_URL")?.trim()
    ? "https://" + Deno.env.get("VERCEL_URL")!.trim()
    : "") ||
  "https://idealy-ai.vercel.app"
);

function redirect(query: string, origin = APP_ORIGIN) {
  // Keep OAuth returns inside the Vite-authenticated studio. /connectors is a
  // legacy Next.js page and would take the user out of the current workspace.
  const target = new URL("/studio/connectors", origin);
  target.search = query;
  return Response.redirect(target.toString());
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
  if (parsed.origin !== candidate || parsed.username || parsed.password || (parsed.pathname !== "/" && parsed.pathname !== "")) {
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

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function basicAuth(clientId: string, clientSecret: string) {
  return "Basic " + btoa(clientId + ":" + clientSecret);
}

type TokenResult = {
  access_token?: string;
  refresh_token?: string;
  token_type?: string;
  scope?: string;
  expires_in?: number;
  owner?: { user?: { id?: string; name?: string; person?: { email?: string } } };
  bot_id?: string;
  workspace_id?: string;
  workspace_name?: string;
  authed_user?: {
    id?: string;
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    expires_in?: number;
    token_type?: string;
  };
  team?: { id?: string; name?: string };
  id?: string;
  username?: string;
  global_name?: string;
  error?: string;
};

type OAuthProviderConfig = {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  needsBasic: boolean;
  requiresClientSecret?: boolean;
  tokenEncoding?: "form" | "json";
};

function providerConfig(provider: string): OAuthProviderConfig | null {
  switch (provider) {
    case "github":
      return {
        clientId: env("GITHUB_OAUTH_CLIENT_ID") || env("GITHUB_CLIENT_ID"),
        clientSecret: env("GITHUB_OAUTH_CLIENT_SECRET") || env("GITHUB_CLIENT_SECRET"),
        tokenUrl: "https://github.com/login/oauth/access_token",
        needsBasic: false,
      };
    case "canva":
      return {
        clientId: env("CANVA_CLIENT_ID"),
        clientSecret: env("CANVA_CLIENT_SECRET"),
        tokenUrl: "https://api.canva.com/rest/v1/oauth/token",
        needsBasic: true,
      };
    case "figma":
      return {
        clientId: env("FIGMA_CLIENT_ID"),
        clientSecret: env("FIGMA_CLIENT_SECRET"),
        tokenUrl: "https://api.figma.com/v1/oauth/token",
        needsBasic: true,
      };
    case "google":
    case "google-cloud":
      return {
        clientId: provider === "google-cloud"
          ? env("GOOGLE_CLOUD_CLIENT_ID") || env("GOOGLE_OAUTH_CLIENT_ID") || env("GOOGLE_CLIENT_ID")
          : env("GOOGLE_OAUTH_CLIENT_ID") || env("GOOGLE_CLIENT_ID") || env("GOOGLE_CLOUD_CLIENT_ID"),
        clientSecret: provider === "google-cloud"
          ? env("GOOGLE_CLOUD_CLIENT_SECRET") || env("GOOGLE_OAUTH_CLIENT_SECRET") || env("GOOGLE_CLIENT_SECRET")
          : env("GOOGLE_OAUTH_CLIENT_SECRET") || env("GOOGLE_CLIENT_SECRET") || env("GOOGLE_CLOUD_CLIENT_SECRET"),
        tokenUrl: "https://oauth2.googleapis.com/token",
        needsBasic: false,
      };
    case "notion":
      return {
        clientId: env("NOTION_CLIENT_ID"),
        clientSecret: env("NOTION_CLIENT_SECRET"),
        tokenUrl: "https://api.notion.com/v1/oauth/token",
        needsBasic: true,
      };
    case "slack":
      return {
        clientId: env("SLACK_CLIENT_ID"),
        clientSecret: env("SLACK_CLIENT_SECRET"),
        tokenUrl: "https://slack.com/api/oauth.v2.access",
        needsBasic: false,
      };
    case "vercel":
      return {
        clientId: env("VERCEL_APP_CLIENT_ID") || env("NEXT_PUBLIC_VERCEL_APP_CLIENT_ID"),
        clientSecret: env("VERCEL_APP_CLIENT_SECRET"),
        tokenUrl: "https://api.vercel.com/login/oauth/token",
        needsBasic: false,
      };
    case "supabase":
      return {
        clientId: env("SUPABASE_CLIENT_ID"),
        clientSecret: env("SUPABASE_CLIENT_SECRET"),
        tokenUrl: "https://api.supabase.com/v1/oauth/token",
        needsBasic: true,
        requiresClientSecret: true,
      };
    case "gitlab":
      return {
        clientId: env("GITLAB_CLIENT_ID"),
        clientSecret: env("GITLAB_CLIENT_SECRET") || env("GITLAB_SECRET_CLIENT"),
        tokenUrl: "https://gitlab.com/oauth/token",
        needsBasic: false,
      };
    case "atlassian":
      return {
        clientId: env("ATLASSIAN_CLIENT_ID"),
        clientSecret: env("ATLASSIAN_CLIENT_SECRET"),
        tokenUrl: "https://auth.atlassian.com/oauth/token",
        needsBasic: false,
        tokenEncoding: "json",
      };
    case "discord":
      return {
        clientId: env("DISCORD_CLIENT_ID"),
        clientSecret: env("DISCORD_CLIENT_SECRET"),
        tokenUrl: "https://discord.com/api/oauth2/token",
        needsBasic: false,
        requiresClientSecret: false,
      };
    case "shopify":
      return {
        clientId: env("SHOPIFY_CLIENT_ID"),
        clientSecret: env("SHOPIFY_CLIENT_SECRET"),
        tokenUrl: "",
        needsBasic: false,
        tokenEncoding: "json",
      };
    default:
      return null;
  }
}

async function verifyShopifyHmac(url: URL, clientSecret: string) {
  const supplied = url.searchParams.get("hmac") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const message = Array.from(url.searchParams.entries())
    .filter(([key]) => key !== "hmac")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(clientSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  const expected = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  let difference = expected.length ^ supplied.length;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ (supplied.charCodeAt(index) || 0);
  }
  return difference === 0;
}

async function identityFor(
  provider: string,
  token: TokenResult,
  accessToken: string,
  metadata: Record<string, unknown> = {},
) {
  if (provider === "github") {
    const userResponse = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: "Bearer " + accessToken,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    const githubUser = await userResponse.json().catch(() => null) as { id?: number; login?: string; name?: string; email?: string } | null;
    if (!userResponse.ok || typeof githubUser?.id !== "number" || !githubUser.login) throw new Error("github_identity_failed");
    return {
      externalAccountId: String(githubUser.id),
      displayName: githubUser.name || githubUser.login || "GitHub",
      metadata: { login: githubUser.login ?? null, email: githubUser.email ?? null },
    };
  }

  if (provider === "canva") {
    const profileResponse = await fetch("https://api.canva.com/rest/v1/users/me/profile", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const profile = await profileResponse.json().catch(() => null) as { profile?: { display_name?: string } } | null;
    const accountResponse = await fetch("https://api.canva.com/rest/v1/users/me", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const identity = await accountResponse.json().catch(() => null) as { team_user?: { user_id?: string; team_id?: string } } | null;
    if (!profileResponse.ok || !accountResponse.ok || !identity?.team_user?.user_id) throw new Error("canva_identity_failed");
    return {
      externalAccountId: identity.team_user.user_id,
      displayName: profile?.profile?.display_name || "Canva",
      metadata: { teamId: identity.team_user.team_id ?? null },
    };
  }

  if (provider === "figma") {
    const response = await fetch("https://api.figma.com/v1/me", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const profile = await response.json().catch(() => null) as { id?: string; handle?: string; email?: string; img_url?: string } | null;
    if (!response.ok || !profile?.id) throw new Error("figma_identity_failed");
    return {
      externalAccountId: profile.id,
      displayName: profile.handle || profile.email || "Figma",
      metadata: { email: profile.email ?? null, avatar: profile.img_url ?? null },
    };
  }

  if (provider === "google" || provider === "google-cloud") {
    const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const profile = await response.json().catch(() => null) as { sub?: string; name?: string; email?: string; picture?: string } | null;
    if (!response.ok || !profile?.sub) throw new Error("google_identity_failed");
    return {
      externalAccountId: profile.sub,
      displayName: profile.name || profile.email || (provider === "google-cloud" ? "Google Cloud" : "Google Drive"),
      metadata: { email: profile.email ?? null, picture: profile.picture ?? null },
    };
  }

  if (provider === "notion") {
    const ownerId = token.owner?.user?.id || token.bot_id;
    if (!ownerId) throw new Error("notion_identity_failed");
    return {
      externalAccountId: ownerId,
      displayName: token.owner?.user?.name || token.owner?.user?.person?.email || token.workspace_name || "Notion",
      metadata: {
        workspaceId: token.workspace_id ?? null,
        workspaceName: token.workspace_name ?? null,
      },
    };
  }

  if (provider === "slack") {
    const response = await fetch("https://slack.com/api/auth.test", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const profile = await response.json().catch(() => null) as { ok?: boolean; user_id?: string; user?: string; team_id?: string; team?: string } | null;
    if (!profile?.ok || !profile.user_id) throw new Error("slack_identity_failed");
    return {
      externalAccountId: profile.user_id,
      displayName: profile.user || profile.team || "Slack",
      metadata: { teamId: profile.team_id ?? null, teamName: profile.team ?? null },
    };
  }

  if (provider === "vercel") {
    const response = await fetch("https://api.vercel.com/login/oauth/userinfo", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const profile = await response.json().catch(() => null) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      preferred_username?: string;
      picture?: string;
    } | null;
    if (!response.ok || !profile?.sub) throw new Error("vercel_identity_failed");
    return {
      externalAccountId: profile.sub,
      displayName: profile.name || profile.preferred_username || profile.email || "Vercel",
      metadata: {
        email: profile.email ?? null,
        emailVerified: profile.email_verified ?? null,
        avatar: profile.picture ?? null,
      },
    };
  }

  if (provider === "supabase") {
    const response = await fetch("https://api.supabase.com/v1/projects", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const projects = await response.json().catch(() => null) as Array<{ id?: string; name?: string; organization_id?: string }> | null;
    if (!response.ok || !Array.isArray(projects)) throw new Error("supabase_identity_failed");
    return {
      externalAccountId: "supabase-account",
      displayName: "Supabase",
      metadata: {
        projectCount: projects.length,
        organizationIds: Array.from(new Set(projects.map((project) => project.organization_id).filter((id): id is string => Boolean(id)))),
      },
    };
  }

  if (provider === "gitlab") {
    const response = await fetch("https://gitlab.com/api/v4/user", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const profile = await response.json().catch(() => null) as { id?: number; username?: string; name?: string; avatar_url?: string } | null;
    if (!response.ok || typeof profile?.id !== "number" || !profile.username) throw new Error("gitlab_identity_failed");
    return {
      externalAccountId: String(profile.id),
      displayName: profile.name || profile.username,
      metadata: { username: profile.username, avatar: profile.avatar_url ?? null },
    };
  }

  if (provider === "atlassian") {
    const response = await fetch("https://api.atlassian.com/oauth/token/accessible-resources", {
      headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" },
    });
    const sites = await response.json().catch(() => null) as Array<{ id?: string; name?: string; url?: string; scopes?: string[] }> | null;
    if (!response.ok || !Array.isArray(sites)) throw new Error("atlassian_identity_failed");
    return {
      externalAccountId: sites[0]?.id || "atlassian-account",
      displayName: sites[0]?.name || "Atlassian",
      metadata: { sites: sites.map(({ id, name, url, scopes }) => ({ id, name, url, scopes })) },
    };
  }

  if (provider === "discord") {
    const response = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: "Bearer " + accessToken },
    });
    const profile = await response.json().catch(() => null) as { id?: string; username?: string; global_name?: string; avatar?: string } | null;
    if (!response.ok || !profile?.id) throw new Error("discord_identity_failed");
    return {
      externalAccountId: profile.id,
      displayName: profile.global_name || profile.username || "Discord",
      metadata: { username: profile.username ?? null, avatar: profile.avatar ?? null },
    };
  }

  if (provider === "shopify") {
    const shopDomain = typeof metadata.shop_domain === "string" ? metadata.shop_domain : "";
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shopDomain)) throw new Error("shopify_shop_invalid");
    const response = await fetch(`https://${shopDomain}/admin/api/2026-10/shop.json`, {
      headers: { "X-Shopify-Access-Token": accessToken, Accept: "application/json" },
    });
    const payload = await response.json().catch(() => null) as { shop?: { id?: number; name?: string; domain?: string; email?: string } } | null;
    if (!response.ok || !payload?.shop?.id) throw new Error("shopify_identity_failed");
    return {
      externalAccountId: String(payload.shop.id),
      displayName: payload.shop.name || shopDomain,
      metadata: { shopDomain, domain: payload.shop.domain ?? shopDomain },
    };
  }

  throw new Error("unsupported_provider");
}

Deno.serve(async (request) => {
  let callbackOrigin = APP_ORIGIN;
  const redirectToApp = (query: string) => redirect(query, callbackOrigin);
  if (request.method !== "GET") return redirectToApp("error=method_not_allowed");

  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const providerError = url.searchParams.get("error");

    if (!state) {
      return redirectToApp(providerError
        ? "error=" + encodeURIComponent(providerError)
        : "error=missing_code_or_state");
    }

    const supabaseUrl = env("SUPABASE_URL");
    const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) return redirectToApp("error=oauth_server_not_configured");

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const stateHash = await sha256(state);
    const { data: oauthState, error: stateError } = await admin
      .from("integration_oauth_states")
      .select("id,user_id,provider,redirect_uri,expires_at,consumed_at,metadata")
      .eq("state_hash", stateHash)
      .maybeSingle();

    if (stateError || !oauthState) return redirectToApp("error=invalid_or_expired_state");

    const metadata =
      oauthState.metadata && typeof oauthState.metadata === "object"
        ? oauthState.metadata as Record<string, unknown>
        : {};
    if (isTrustedReturnOrigin(metadata.return_origin)) {
      callbackOrigin = metadata.return_origin;
    }
    if (
      oauthState.consumed_at ||
      new Date(oauthState.expires_at).getTime() <= Date.now()
    ) return redirectToApp("error=invalid_or_expired_state");

    if (providerError) return redirectToApp("error=" + encodeURIComponent(providerError));
    if (!code) return redirectToApp("error=missing_code_or_state");

    const provider = oauthState.provider as string;
    const config = providerConfig(provider);
    if (
      !config ||
      !config.clientId ||
      (config.requiresClientSecret !== false && !config.clientSecret)
    ) return redirectToApp("error=provider_not_configured");

    if (provider === "shopify") {
      const storedShop = typeof metadata.shop_domain === "string" ? metadata.shop_domain : "";
      const callbackShop = (url.searchParams.get("shop") ?? "").toLowerCase();
      if (!storedShop || callbackShop !== storedShop || !await verifyShopifyHmac(url, config.clientSecret)) {
        return redirectToApp("error=invalid_shopify_callback");
      }
    }

    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: oauthState.redirect_uri,
    });

    if (!config.needsBasic) body.set("client_id", config.clientId);
    if (!config.needsBasic && config.clientSecret) body.set("client_secret", config.clientSecret);

    if (provider === "shopify") {
      body.delete("grant_type");
      body.delete("redirect_uri");
    }

    if (provider === "atlassian") {
      body.set("client_secret", config.clientSecret);
    }

    if (
      provider === "canva" ||
      provider === "figma" ||
      provider === "google" ||
      provider === "google-cloud" ||
      provider === "supabase" ||
      provider === "gitlab" ||
      provider === "discord" ||
      provider === "vercel"
    ) {
      const verifier = typeof metadata.code_verifier === "string" ? metadata.code_verifier : "";
      if (!verifier) return redirectToApp("error=missing_pkce_state");
      body.set("code_verifier", verifier);
    }

    const tokenUrl = provider === "shopify"
      ? `https://${String(metadata.shop_domain)}/admin/oauth/access_token`
      : config.tokenUrl;
    const tokenBody = provider === "shopify"
      ? new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        expiring: "1",
      })
      : provider === "atlassian"
        ? JSON.stringify({
          grant_type: "authorization_code",
          code,
          redirect_uri: oauthState.redirect_uri,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        })
        : body;
    const tokenResponse = await fetch(tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": provider === "atlassian"
          ? "application/json"
          : "application/x-www-form-urlencoded",
        ...(config.needsBasic ? { Authorization: basicAuth(config.clientId, config.clientSecret) } : {}),
        ...(provider === "github" ? { Accept: "application/json" } : {}),
      },
      body: tokenBody,
    });
    const tokenData = await tokenResponse.json().catch(() => null) as TokenResult | null;

    const accessToken =
      provider === "slack"
        ? tokenData?.authed_user?.access_token ?? tokenData?.access_token ?? ""
        : tokenData?.access_token ?? "";
    if (!tokenResponse.ok || !tokenData || !accessToken) {
      console.error("OAuth token exchange failed", provider, tokenResponse.status, tokenData?.error);
      return redirectToApp("error=token_exchange_failed");
    }

    const identity = await identityFor(provider, tokenData, accessToken, metadata);
    const now = new Date();
    const tokenExpiresIn = provider === "slack"
      ? tokenData.authed_user?.expires_in ?? tokenData.expires_in
      : tokenData.expires_in;
    const tokenRefreshToken = provider === "slack"
      ? tokenData.authed_user?.refresh_token ?? tokenData.refresh_token
      : tokenData.refresh_token;
    const tokenType = provider === "slack"
      ? tokenData.authed_user?.token_type ?? tokenData.token_type
      : tokenData.token_type;
    const scopeValue = provider === "slack"
      ? tokenData.authed_user?.scope ?? tokenData.scope
      : tokenData.scope;
    const expiresAt =
      typeof tokenExpiresIn === "number"
        ? new Date(now.getTime() + tokenExpiresIn * 1000).toISOString()
        : null;

    const encrypted = await encryptIntegrationToken(JSON.stringify({
      accessToken,
      refreshToken: tokenRefreshToken ?? null,
      tokenType: tokenType ?? "Bearer",
      expiresAt,
      scope: scopeValue ?? null,
      provider,
    }));

    const scopes = String(scopeValue ?? "")
      .split(/[, ]+/)
      .map((scope) => scope.trim())
      .filter(Boolean);

    const { data: integration, error: integrationError } = await admin
      .from("user_integrations")
      .upsert({
        user_id: oauthState.user_id,
        provider,
        connection_type: "oauth",
        external_account_id: identity.externalAccountId,
        display_name: identity.displayName,
        credential_reference: "oauth:" + provider,
        scopes,
        status: "active",
        last_verified_at: now.toISOString(),
        expires_at: expiresAt,
        metadata: identity.metadata,
        updated_at: now.toISOString(),
      }, { onConflict: "user_id,provider" })
      .select("id")
      .single();

    if (integrationError || !integration) return redirectToApp("error=storage_failed");

    const { error: credentialError } = await admin
      .from("integration_credentials")
      .upsert({
        integration_id: integration.id,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        algorithm: "AES-GCM-256",
        key_version: 1,
        rotated_at: now.toISOString(),
      }, { onConflict: "integration_id" });

    if (credentialError) {
      await admin.from("user_integrations").update({ status: "error" }).eq("id", integration.id);
      return redirectToApp("error=credential_storage_failed");
    }

    // A successful OAuth consent also activates the matching connector plugin
    // with the permissions required by its declared tools. Provider-level writes
    // still require an explicit action confirmation at execution time.
    const pluginPermissions: Record<string, string[]> = {
      github: ["tool.execute", "repository.read", "repository.write"],
      canva: ["tool.execute", "files.read", "files.write", "asset.generate"],
      figma: ["tool.execute", "files.read"],
      google: ["tool.execute", "project.read"],
      "google-cloud": ["tool.execute", "project.read"],
      notion: ["tool.execute", "project.read", "project.write"],
      slack: ["tool.execute", "project.read", "network.access"],
      vercel: ["tool.execute", "deployment.execute"],
      supabase: ["tool.execute", "project.read"],
      gitlab: ["tool.execute", "repository.read"],
      atlassian: ["tool.execute", "project.read"],
      discord: ["tool.execute", "project.read"],
      shopify: ["tool.execute", "project.read"],
    };
    const pluginId = provider === "google" ? "google-drive" : provider;
    if (pluginPermissions[provider]) {
      const { data: pluginInstallation, error: pluginInstallError } = await admin
        .from("plugin_installations")
        .upsert({
          user_id: oauthState.user_id,
          plugin_id: pluginId,
          plugin_version: "1.0.0",
          state: "installed",
          granted_permissions: pluginPermissions[provider],
          connector_provider: provider,
          configuration: {},
          installed_at: now.toISOString(),
          updated_at: now.toISOString(),
        }, { onConflict: "user_id,plugin_id" })
        .select("id")
        .single();

      if (pluginInstallError || !pluginInstallation) {
        console.error("Plugin installation bootstrap failed", pluginId, pluginInstallError);
        return redirectToApp("error=plugin_activation_failed");
      }

      await admin.from("plugin_events").insert({
        user_id: oauthState.user_id,
        plugin_id: pluginId,
        event_type: "plugin_installed",
        to_state: "installed",
        payload: { source: "oauth_callback", provider },
      });
    }

    const { error: consumeStateError } = await admin
      .from("integration_oauth_states")
      .update({ consumed_at: now.toISOString() })
      .eq("id", oauthState.id)
      .eq("user_id", oauthState.user_id)
      .is("consumed_at", null);

    if (consumeStateError) return redirectToApp("error=state_consume_failed");

    return redirectToApp(
      "connected=" + encodeURIComponent(provider) +
      "&display=" + encodeURIComponent(identity.displayName),
    );
  } catch (error) {
    console.error("integration-callback failed", error);
    return redirectToApp("error=integration_callback_failed");
  }
});
