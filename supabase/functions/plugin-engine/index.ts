import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticate } from "../_shared/auth.ts";
import { corsResponse, optionsResponse } from "../_shared/cors.ts";
import {
  decryptIntegrationToken,
  encryptIntegrationToken,
} from "../_shared/integrationCrypto.ts";
import { getVercelAccessToken } from "../_shared/vercelToken.ts";

type Plan = "free" | "pro" | "business";

type Tool = {
  permissions: string[];
  risk: "read" | "write" | "publish" | "financial";
  requiresConfirmation: boolean;
  provider?: string;
  requiredScopes?: string[];
};

type Manifest = {
  id: string;
  minimumPlan: Plan;
  provider: string | null;
  requiredScopes: string[];
  tools: Record<string, Tool>;
};

const M: Record<string, Manifest> = {
  github: {
    id: "github", minimumPlan: "free", provider: "github", requiredScopes: ["repo", "read:user"],
    tools: {
      "github-list-repositories": { permissions:["tool.execute","repository.read"], risk:"read", requiresConfirmation:false },
      "github-read-repository": { permissions:["tool.execute","repository.read"], risk:"read", requiresConfirmation:false },
      "github-create-branch": { permissions:["tool.execute","repository.write"], risk:"write", requiresConfirmation:true },
      "github-open-pull-request": { permissions:["tool.execute","repository.write"], risk:"write", requiresConfirmation:true },
    },
  },
  "google-drive": {
    id:"google-drive", minimumPlan:"free", provider:"google", requiredScopes:["https://www.googleapis.com/auth/drive.metadata.readonly"],
    tools:{
      "google-drive-list-drive-files": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "google-drive-read-drive-metadata": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
    },
  },
  "google-cloud": {
    id: "google-cloud", minimumPlan: "free", provider: "google-cloud",
    requiredScopes: ["https://www.googleapis.com/auth/cloud-platform.read-only"],
    tools: {
      "google-cloud-list-gcp-resources": { permissions:["tool.execute","project.read"], risk:"read", requiresConfirmation:false },
    },
  },
  vercel: {
    id:"vercel", minimumPlan:"free", provider:"vercel", requiredScopes:[],
    tools:{
      "vercel-list-projects": {permissions:["tool.execute","deployment.execute"],risk:"read",requiresConfirmation:false},
      "vercel-get-deployment": {permissions:["tool.execute","deployment.execute"],risk:"read",requiresConfirmation:false},
      "vercel-create-preview": {permissions:["tool.execute","deployment.execute"],risk:"publish",requiresConfirmation:true},
      "vercel-deploy-production": {permissions:["tool.execute","deployment.execute"],risk:"publish",requiresConfirmation:true},
    },
  },
  canva: {
    id:"canva", minimumPlan:"free", provider:"canva", requiredScopes:["design:meta:read","design:content:read","design:content:write","asset:read","asset:write"],
    tools:{
      "canva-list-designs": {permissions:["tool.execute","files.read"],risk:"read",requiresConfirmation:false},
      "canva-get-design": {permissions:["tool.execute","files.read"],risk:"read",requiresConfirmation:false},
      "canva-create-design": {permissions:["tool.execute","files.write","asset.generate"],risk:"write",requiresConfirmation:true},
      "canva-export-design": {permissions:["tool.execute","files.read"],risk:"write",requiresConfirmation:true},
    },
  },
  figma: {
    id:"figma", minimumPlan:"free", provider:"figma", requiredScopes:["file_content:read"],
    tools:{
      "figma-read-file": {permissions:["tool.execute","files.read"],risk:"read",requiresConfirmation:false},
      "figma-export-assets": {permissions:["tool.execute","files.read"],risk:"read",requiresConfirmation:false},
    },
  },
  notion: {
    id:"notion", minimumPlan:"free", provider:"notion", requiredScopes:[],
    tools:{
      "notion-search-pages": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "notion-read-page": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "notion-append-page": {permissions:["tool.execute","project.write"],risk:"write",requiresConfirmation:true},
    },
  },
  slack: {
    id:"slack", minimumPlan:"free", provider:"slack", requiredScopes:["channels:read","chat:write"],
    tools:{
      "slack-list-channels": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "slack-send-message": {permissions:["tool.execute","network.access"],risk:"write",requiresConfirmation:true},
    },
  },
  supabase: {
    id:"supabase", minimumPlan:"free", provider:null, requiredScopes: [],
    tools:{
      "supabase-list-projects": { permissions:["tool.execute","project.read"], risk:"read", requiresConfirmation:false, provider:"supabase" },
      "supabase-list-organizations": { permissions:["tool.execute","project.read"], risk:"read", requiresConfirmation:false, provider:"supabase" },
      "supabase-read-mission": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "supabase-read-mission-files": {permissions:["tool.execute","files.read"],risk:"read",requiresConfirmation:false},
      "supabase-append-mission-event": {permissions:["tool.execute","project.write"],risk:"write",requiresConfirmation:true},
    },
  },
  gitlab: {
    id:"gitlab", minimumPlan:"free", provider:"gitlab", requiredScopes:["read_api","read_user"],
    tools:{
      "gitlab-list-projects": {permissions:["tool.execute","repository.read"],risk:"read",requiresConfirmation:false},
      "gitlab-read-project": {permissions:["tool.execute","repository.read"],risk:"read",requiresConfirmation:false},
    },
  },
  atlassian: {
    id:"atlassian", minimumPlan:"free", provider:"atlassian", requiredScopes:["read:jira-work","read:me"],
    tools:{
      "atlassian-list-sites": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "atlassian-list-projects": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
    },
  },
  discord: {
    id:"discord", minimumPlan:"free", provider:"discord", requiredScopes:["identify","guilds"],
    tools:{
      "discord-read-profile": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "discord-list-servers": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
    },
  },
  shopify: {
    id:"shopify", minimumPlan:"free", provider:"shopify", requiredScopes:["read_products"],
    tools:{
      "shopify-list-products": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
    },
  },
  stitch: {
    id:"stitch", minimumPlan:"free", provider:null, requiredScopes:[],
    tools:{
      "stitch-list-projects": {permissions:["tool.execute","files.read"],risk:"read",requiresConfirmation:false},
      "stitch-list-screens": {permissions:["tool.execute","files.read"],risk:"read",requiresConfirmation:false},
      "stitch-generate-screen": {permissions:["tool.execute","files.write","asset.generate"],risk:"write",requiresConfirmation:true},
    },
  },
  stripe: {
    id:"stripe", minimumPlan:"free", provider:null, requiredScopes: [],
    tools:{
      "stripe-read-subscription": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
      "stripe-read-invoice": {permissions:["tool.execute","project.read"],risk:"read",requiresConfirmation:false},
    },
  },
};

const PLAN_RANK: Record<Plan, number> = { free:0, pro:1, business:2 };

function json(req: Request, body: unknown, status = 200) {
  return corsResponse(body, status, req);
}

function safeObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

const TOKEN_PATTERN = /^[a-zA-Z0-9_-]{32,180}$/;

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return "[" + value.map(stableJson).join(",") + "]";
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => JSON.stringify(key) + ":" + stableJson(item));
    return "{" + entries.join(",") + "}";
  }
  return JSON.stringify(value);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function pluginPayloadDigest({
  input,
  missionId,
  pluginId,
  toolId,
}: {
  input: Record<string, unknown>;
  missionId: string;
  pluginId: string;
  toolId: string;
}) {
  return sha256(
    stableJson({
      input,
      missionId,
      pluginId,
      toolId,
    }),
  );
}

async function requireConnectorReady(
  admin: ReturnType<typeof createClient>,
  userId: string,
  manifest: Manifest,
  tool?: Tool,
) {
  const provider = tool?.provider ?? manifest.provider;
  if (!provider) return null;

  const { data: integration, error } = await admin
    .from("user_integrations")
    .select("id,status,scopes")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();

  if (error || !integration || integration.status !== "active") {
    throw new Error("CONNECTOR_NOT_ACTIVE");
  }

  const grantedScopes = new Set<string>(
    Array.isArray(integration.scopes)
      ? integration.scopes.filter((scope): scope is string => typeof scope === "string")
      : [],
  );

  const requiredScopes = tool?.requiredScopes ?? manifest.requiredScopes;
  const missingScopes = requiredScopes.filter((scope) =>
    !grantedScopes.has(scope)
  );

  if (missingScopes.length > 0) {
    throw new Error(`CONNECTOR_SCOPES_MISSING:${missingScopes.join(",")}`);
  }

  return integration.id as string;
}

async function readIntegrationMetadata(
  admin: ReturnType<typeof createClient>,
  userId: string,
  provider: string,
) {
  const { data: integration, error } = await admin
    .from("user_integrations")
    .select("metadata,status")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  if (error || !integration || integration.status !== "active") {
    throw new Error("CONNECTOR_NOT_ACTIVE");
  }
  return safeObject(integration.metadata);
}

type StoredOAuthToken = {
  accessToken?: unknown;
  refreshToken?: unknown;
  tokenType?: unknown;
  expiresAt?: unknown;
  scope?: unknown;
  provider?: unknown;
};

function oauthClientCredentials(provider: string) {
  switch (provider) {
    case "google-cloud":
      return {
        id: Deno.env.get("GOOGLE_CLOUD_CLIENT_ID") || Deno.env.get("GOOGLE_OAUTH_CLIENT_ID") || Deno.env.get("GOOGLE_CLIENT_ID") || "",
        secret: Deno.env.get("GOOGLE_CLOUD_CLIENT_SECRET") || Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET") || Deno.env.get("GOOGLE_CLIENT_SECRET") || "",
      };
    case "google":
      return {
        id: Deno.env.get("GOOGLE_OAUTH_CLIENT_ID") || Deno.env.get("GOOGLE_CLIENT_ID") || Deno.env.get("GOOGLE_CLOUD_CLIENT_ID") || "",
        secret: Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET") || Deno.env.get("GOOGLE_CLIENT_SECRET") || Deno.env.get("GOOGLE_CLOUD_CLIENT_SECRET") || "",
      };
    case "supabase":
      return { id: Deno.env.get("SUPABASE_CLIENT_ID") ?? "", secret: Deno.env.get("SUPABASE_CLIENT_SECRET") ?? "" };
    case "shopify":
      return { id: Deno.env.get("SHOPIFY_CLIENT_ID") ?? "", secret: Deno.env.get("SHOPIFY_CLIENT_SECRET") ?? "" };
    case "gitlab":
      return { id: Deno.env.get("GITLAB_CLIENT_ID") ?? "", secret: Deno.env.get("GITLAB_CLIENT_SECRET") || Deno.env.get("GITLAB_SECRET_CLIENT") || "" };
    case "atlassian":
      return { id: Deno.env.get("ATLASSIAN_CLIENT_ID") ?? "", secret: Deno.env.get("ATLASSIAN_CLIENT_SECRET") ?? "" };
    case "discord":
      return { id: Deno.env.get("DISCORD_CLIENT_ID") ?? "", secret: Deno.env.get("DISCORD_CLIENT_SECRET") ?? "" };
    case "slack":
      return { id: Deno.env.get("SLACK_CLIENT_ID") ?? "", secret: Deno.env.get("SLACK_CLIENT_SECRET") ?? "" };
    case "figma":
      return { id: Deno.env.get("FIGMA_CLIENT_ID") ?? "", secret: Deno.env.get("FIGMA_CLIENT_SECRET") ?? "" };
    case "notion":
      return { id: Deno.env.get("NOTION_CLIENT_ID") ?? "", secret: Deno.env.get("NOTION_CLIENT_SECRET") ?? "" };
    case "canva":
      return { id: Deno.env.get("CANVA_CLIENT_ID") ?? "", secret: Deno.env.get("CANVA_CLIENT_SECRET") ?? "" };
    default:
      return { id: "", secret: "" };
  }
}

function refreshEndpoint(provider: string, metadata: Record<string, unknown>) {
  if (provider === "shopify") {
    const shopDomain = typeof metadata.shopDomain === "string" ? metadata.shopDomain.toLowerCase() : "";
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shopDomain)) {
      throw new Error("SHOPIFY_STORE_NOT_CONFIGURED");
    }
    return `https://${shopDomain}/admin/oauth/access_token`;
  }
  const endpoints: Record<string, string> = {
    "google-cloud": "https://oauth2.googleapis.com/token",
    google: "https://oauth2.googleapis.com/token",
    supabase: "https://api.supabase.com/v1/oauth/token",
    gitlab: "https://gitlab.com/oauth/token",
    atlassian: "https://auth.atlassian.com/oauth/token",
    discord: "https://discord.com/api/oauth2/token",
    slack: "https://slack.com/api/oauth.v2.access",
    figma: "https://api.figma.com/v1/oauth/token",
    notion: "https://api.notion.com/v1/oauth/token",
    canva: "https://api.canva.com/rest/v1/oauth/token",
  };
  return endpoints[provider] ?? "";
}

async function readCredentialToken(ciphertext: string, iv: string) {
  const decrypted = await decryptIntegrationToken(ciphertext, iv);
  try {
    const parsed = JSON.parse(decrypted) as StoredOAuthToken;
    if (typeof parsed.accessToken === "string" && parsed.accessToken.length > 0) return parsed;
  } catch {
    // Older connector credentials may contain the raw token string.
  }
  if (!decrypted.trim()) throw new Error("CONNECTOR_CREDENTIAL_INVALID");
  return { accessToken: decrypted } satisfies StoredOAuthToken;
}

async function refreshStoredToken(
  admin: ReturnType<typeof createClient>,
  userId: string,
  provider: string,
  integrationId: string,
  metadata: Record<string, unknown>,
  credential: { ciphertext: string; iv: string },
  current: StoredOAuthToken,
) {
  const refreshToken = typeof current.refreshToken === "string" ? current.refreshToken : "";
  if (!refreshToken) {
    await admin.from("user_integrations").update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", integrationId).eq("user_id", userId);
    throw new Error("CONNECTOR_REAUTH_REQUIRED");
  }

  const { id: clientId, secret: clientSecret } = oauthClientCredentials(provider);
  const endpoint = refreshEndpoint(provider, metadata);
  if (!endpoint || !clientId || (!clientSecret && provider !== "discord")) {
    throw new Error("CONNECTOR_REFRESH_NOT_CONFIGURED");
  }

  let headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
  let body: BodyInit;
  const form = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken });
  if (provider === "atlassian") {
    headers = { "Content-Type": "application/json", Accept: "application/json" };
    body = JSON.stringify({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret });
  } else if (provider === "figma" || provider === "notion" || provider === "canva") {
    headers.Authorization = `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
    body = form;
  } else {
    form.set("client_id", clientId);
    if (clientSecret) form.set("client_secret", clientSecret);
    body = form;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);

  // Rotating providers can race two requests near expiry. If another request
  // already stored its replacement token, use that instead of invalidating it.
  const readLatest = async () => {
    const { data } = await admin.from("integration_credentials").select("ciphertext,iv")
      .eq("integration_id", integrationId).maybeSingle();
    if (!data || data.ciphertext === credential.ciphertext) return null;
    const latest = await readCredentialToken(data.ciphertext, data.iv);
    return typeof latest.accessToken === "string" ? latest.accessToken : null;
  };

  if (!response) {
    const latest = await readLatest();
    if (latest) return latest;
    throw new Error("CONNECTOR_REFRESH_UNAVAILABLE");
  }
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
  const nested = safeObject(safeObject(payload?.authed_user));
  const accessToken = typeof nested.access_token === "string"
    ? nested.access_token
    : typeof payload?.access_token === "string" ? payload.access_token : "";
  if (!response.ok || !accessToken || payload?.ok === false) {
    const latest = await readLatest();
    if (latest) return latest;
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      await admin.from("user_integrations").update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", integrationId).eq("user_id", userId);
      throw new Error("CONNECTOR_REAUTH_REQUIRED");
    }
    throw new Error(`CONNECTOR_REFRESH_HTTP_${response.status}`);
  }

  const expiresIn = typeof nested.expires_in === "number"
    ? nested.expires_in
    : typeof payload?.expires_in === "number" ? payload.expires_in : null;
  const now = new Date();
  const expiresAt = expiresIn ? new Date(now.getTime() + expiresIn * 1000).toISOString() : null;
  const refreshed: StoredOAuthToken = {
    accessToken,
    refreshToken: nested.refresh_token ?? payload?.refresh_token ?? refreshToken,
    tokenType: nested.token_type ?? payload?.token_type ?? current.tokenType ?? "Bearer",
    expiresAt,
    scope: nested.scope ?? payload?.scope ?? current.scope ?? null,
    provider,
  };
  const encrypted = await encryptIntegrationToken(JSON.stringify(refreshed));
  const { data: saved, error: saveError } = await admin.from("integration_credentials").update({
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    rotated_at: now.toISOString(),
  }).eq("integration_id", integrationId).eq("ciphertext", credential.ciphertext)
    .eq("iv", credential.iv).select("integration_id").maybeSingle();
  if (saveError) throw new Error("CONNECTOR_REFRESH_SAVE_FAILED");
  if (!saved) {
    const latest = await readLatest();
    if (latest) return latest;
    throw new Error("CONNECTOR_REFRESH_SAVE_FAILED");
  }
  await admin.from("user_integrations").update({
    status: "active",
    expires_at: expiresAt,
    last_verified_at: now.toISOString(),
    updated_at: now.toISOString(),
  }).eq("id", integrationId).eq("user_id", userId);
  return accessToken;
}

async function readToken(admin: ReturnType<typeof createClient>, userId: string, provider: string) {
  if (provider === "vercel") {
    const token = await getVercelAccessToken(admin, userId);
    if (!token) throw new Error("CONNECTOR_REAUTH_REQUIRED");
    return token.token;
  }
  const { data: integration, error } = await admin
    .from("user_integrations")
    .select("id,status,expires_at,metadata")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  if (error || !integration || integration.status !== "active") {
    throw new Error("CONNECTOR_NOT_ACTIVE");
  }
  const { data: credential } = await admin
    .from("integration_credentials")
    .select("ciphertext,iv")
    .eq("integration_id", integration.id)
    .maybeSingle();
  if (!credential) throw new Error("CONNECTOR_CREDENTIAL_MISSING");

  const current = await readCredentialToken(credential.ciphertext, credential.iv);
  if (typeof current.accessToken !== "string") throw new Error("CONNECTOR_CREDENTIAL_INVALID");
  const expiresAt = typeof current.expiresAt === "string"
    ? Date.parse(current.expiresAt)
    : integration.expires_at ? Date.parse(integration.expires_at) : Number.NaN;
  if (Number.isFinite(expiresAt) && expiresAt <= Date.now() + 60_000) {
    return refreshStoredToken(
      admin,
      userId,
      provider,
      integration.id,
      safeObject(integration.metadata),
      credential,
      current,
    );
  }
  return current.accessToken;
}

async function providerFetch(url: string, token: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "message" in data
        ? String(data.message)
        : `PROVIDER_HTTP_${response.status}`;
    throw new Error(message);
  }

  if (
    data &&
    typeof data === "object" &&
    "ok" in data &&
    (data as { ok?: unknown }).ok === false
  ) {
    const message =
      "error" in data && typeof (data as { error?: unknown }).error === "string"
        ? String((data as { error: string }).error)
        : "PROVIDER_RESPONSE_NOT_OK";
    throw new Error(message);
  }

  return data;
}

type StitchRpcEnvelope = {
  error?: { code?: number; message?: string };
  result?: {
    content?: Array<{ type?: string; text?: string }>;
    structuredContent?: unknown;
    isError?: boolean;
  };
};

async function stitchRpcPayload(response: Response): Promise<StitchRpcEnvelope | null> {
  const body = await response.text();
  if (!body.trim()) return null;
  const candidates = response.headers.get("content-type")?.includes("text/event-stream")
    ? body.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim())
    : [body];
  for (const candidate of candidates.reverse()) {
    try {
      return JSON.parse(candidate) as StitchRpcEnvelope;
    } catch {
      // A stream can include keep-alives or more than one event; inspect the
      // next data frame without logging any response body that may be private.
    }
  }
  throw new Error("STITCH_INVALID_RESPONSE");
}

async function callStitchTool(name: string, args: Record<string, unknown>) {
  const apiKey = Deno.env.get("STITCH_API_KEY")?.trim() ?? "";
  if (!apiKey) throw new Error("STITCH_NOT_CONFIGURED");
  const endpoint = "https://stitch.googleapis.com/mcp";
  const post = async (
    payload: Record<string, unknown>,
    sessionId?: string,
  ) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": "2025-03-26",
        "X-Goog-Api-Key": apiKey,
        ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) throw new Error(`STITCH_HTTP_${response.status}`);
    return { response, envelope: await stitchRpcPayload(response) };
  };

  const initialized = await post({
    jsonrpc: "2.0",
    id: crypto.randomUUID(),
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "idealy", version: "1.0.0" },
    },
  });
  if (initialized.envelope?.error) throw new Error("STITCH_INITIALIZE_FAILED");
  const sessionId = initialized.response.headers.get("Mcp-Session-Id") ?? undefined;

  await post({
    jsonrpc: "2.0",
    method: "notifications/initialized",
  }, sessionId);

  const called = await post({
    jsonrpc: "2.0",
    id: crypto.randomUUID(),
    method: "tools/call",
    params: { name, arguments: args },
  }, sessionId);
  if (called.envelope?.error || !called.envelope?.result) {
    throw new Error("STITCH_TOOL_FAILED");
  }
  const result = called.envelope.result;
  if (result.isError) throw new Error("STITCH_TOOL_FAILED");
  if (result.structuredContent !== undefined) return result.structuredContent;
  const text = result.content?.find((item) => item.type === "text")?.text;
  if (typeof text === "string") {
    try { return JSON.parse(text); } catch { return { text }; }
  }
  return result;
}

async function existingStitchProject(
  admin: ReturnType<typeof createClient>,
  userId: string,
) {
  const { data, error } = await admin
    .from("user_stitch_workspaces")
    .select("project_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("STITCH_WORKSPACE_LOOKUP_FAILED");
  return typeof data?.project_id === "string" ? data.project_id : null;
}

async function ensureStitchProject(
  admin: ReturnType<typeof createClient>,
  userId: string,
) {
  const existing = await existingStitchProject(admin, userId);
  if (existing) return existing;
  const created = safeObject(await callStitchTool("create_project", {
    title: `Idealy workspace ${userId.slice(0, 8)}`,
  }));
  const name = typeof created.name === "string" ? created.name : "";
  const projectId = typeof created.projectId === "string"
    ? created.projectId
    : name.split("/").filter(Boolean).at(-1) ?? "";
  if (!projectId || projectId.length > 200) throw new Error("STITCH_PROJECT_CREATE_FAILED");

  const { error } = await admin.from("user_stitch_workspaces").insert({
    user_id: userId,
    project_id: projectId,
  });
  if (error) {
    const raced = await existingStitchProject(admin, userId);
    if (raced) return raced;
    throw new Error("STITCH_WORKSPACE_SAVE_FAILED");
  }
  return projectId;
}

async function executeProvider(
  admin: ReturnType<typeof createClient>,
  userId: string,
  pluginId: string,
  toolId: string,
  input: Record<string, unknown>,
  req: Request,
) {
  if (pluginId === "supabase") {
    if (toolId === "supabase-list-projects") {
      const token = await readToken(admin, userId, "supabase");
      return providerFetch("https://api.supabase.com/v1/projects", token);
    }
    if (toolId === "supabase-list-organizations") {
      const token = await readToken(admin, userId, "supabase");
      return providerFetch("https://api.supabase.com/v1/organizations", token);
    }
    const missionId = typeof input.missionId === "string" ? input.missionId : "";
    if (!missionId) throw new Error("MISSION_ID_REQUIRED");
    if (toolId === "supabase-read-mission") {
      const { data, error } = await admin.from("missions").select("*").eq("id", missionId).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("MISSION_NOT_FOUND");
      return data;
    }
    if (toolId === "supabase-read-mission-files") {
      const { data, error } = await admin.from("mission_files").select("path,language,checksum,status,version,content").eq("mission_id", missionId).order("path");
      if (error) throw error;
      return data ?? [];
    }
    if (toolId === "supabase-append-mission-event") {
      const type = typeof input.eventType === "string" ? input.eventType : "task_progress";
      const message = typeof input.message === "string" ? input.message : "Plugin event";
      const { data, error } = await admin.rpc("append_orchestration_event", {
        p_mission_id: missionId,
        p_user_id: userId,
        p_event_type: type,
        p_message: message,
        p_task_key: typeof input.taskKey === "string" ? input.taskKey : null,
        p_payload: safeObject(input.payload),
        p_idempotency_key: typeof input.idempotencyKey === "string" ? input.idempotencyKey : crypto.randomUUID(),
      });
      if (error) throw error;
      return data;
    }
  }

  if (pluginId === "stitch") {
    if (!Deno.env.get("STITCH_API_KEY")?.trim()) throw new Error("STITCH_NOT_CONFIGURED");
    if (toolId === "stitch-list-projects") {
      const projectId = await existingStitchProject(admin, userId);
      return { projects: projectId ? [{ id: projectId, title: "Idealy workspace" }] : [] };
    }
    if (toolId === "stitch-list-screens") {
      const projectId = await existingStitchProject(admin, userId);
      return projectId
        ? await callStitchTool("list_screens", { projectId })
        : { screens: [] };
    }
    if (toolId === "stitch-generate-screen") {
      const prompt = typeof input.prompt === "string" ? input.prompt.trim() : "";
      if (!prompt || prompt.length > 5000) throw new Error("STITCH_PROMPT_INVALID");
      const projectId = await ensureStitchProject(admin, userId);
      return callStitchTool("generate_screen_from_text", { projectId, prompt });
    }
    throw new Error("TOOL_NOT_IMPLEMENTED");
  }

  if (pluginId === "stripe") {
    const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
    if (!stripeSecret) throw new Error("STRIPE_NOT_CONFIGURED");
    const { data: profile } = await admin.from("profiles").select("stripe_customer_id").eq("id", userId).maybeSingle();
    if (!profile?.stripe_customer_id) throw new Error("BILLING_PROFILE_NOT_FOUND");
    if (toolId === "stripe-read-subscription") {
      return providerFetch(`https://api.stripe.com/v1/subscriptions?customer=${encodeURIComponent(profile.stripe_customer_id)}&limit=10`, stripeSecret, {
        headers: { Authorization: `Bearer ${stripeSecret}` },
      });
    }
    if (toolId === "stripe-read-invoice") {
      return providerFetch(`https://api.stripe.com/v1/invoices?customer=${encodeURIComponent(profile.stripe_customer_id)}&limit=10`, stripeSecret, {
        headers: { Authorization: `Bearer ${stripeSecret}` },
      });
    }
  }

  const manifest = M[pluginId];
  const provider = manifest?.provider;
  if (!provider) throw new Error("UNSUPPORTED_PLUGIN_PROVIDER");

  const token = await readToken(admin, userId, provider);

  switch (toolId) {
    case "github-list-repositories":
      return providerFetch("https://api.github.com/user/repos?per_page=100&sort=updated", token, {
        headers: {"X-GitHub-Api-Version":"2022-11-28","Accept":"application/vnd.github+json"},
      });
    case "github-read-repository": {
      const owner = String(input.owner ?? "");
      const repo = String(input.repo ?? "");
      if (!owner || !repo) throw new Error("OWNER_AND_REPO_REQUIRED");
      return providerFetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, token, {
        headers: {"X-GitHub-Api-Version":"2022-11-28","Accept":"application/vnd.github+json"},
      });
    }
    case "github-create-branch": {
      const owner = String(input.owner ?? "");
      const repo = String(input.repo ?? "");
      const branch = String(input.branch ?? "");
      const fromBranch = String(input.fromBranch ?? "main");
      if (!owner || !repo || !branch) throw new Error("BRANCH_INPUT_REQUIRED");
      const base = await providerFetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(fromBranch)}`, token, {
        headers: {"X-GitHub-Api-Version":"2022-11-28","Accept":"application/vnd.github+json"},
      });
      return providerFetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`, token, {
        method:"POST",
        headers: {"X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json","Accept":"application/vnd.github+json"},
        body: JSON.stringify({ref:`refs/heads/${branch}`,sha:base.object.sha}),
      });
    }
    case "github-open-pull-request": {
      const owner = String(input.owner ?? "");
      const repo = String(input.repo ?? "");
      const head = String(input.head ?? "");
      const base = String(input.base ?? "main");
      const title = String(input.title ?? "");
      const body = String(input.body ?? "");
      if (!owner || !repo || !head || !title) throw new Error("PULL_REQUEST_INPUT_REQUIRED");
      return providerFetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`, token, {
        method:"POST",
        headers: {"X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json","Accept":"application/vnd.github+json"},
        body: JSON.stringify({head,base,title,body}),
      });
    }
    case "google-drive-list-drive-files": {
      const url = new URL("https://www.googleapis.com/drive/v3/files");
      url.searchParams.set("pageSize", String(Math.min(Number(input.pageSize ?? 50) || 50, 100)));
      url.searchParams.set("fields", "files(id,name,mimeType,modifiedTime,webViewLink),nextPageToken");
      if (typeof input.query === "string" && input.query.trim()) url.searchParams.set("q", input.query.trim());
      return providerFetch(url.toString(), token);
    }
    case "google-drive-read-drive-metadata": {
      const fileId = String(input.fileId ?? "");
      if (!fileId) throw new Error("FILE_ID_REQUIRED");
      return providerFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,modifiedTime,webViewLink,parents,size,owners`, token);
    }
    case "google-cloud-list-gcp-resources": {
      const url = new URL("https://cloudresourcemanager.googleapis.com/v3/projects");
      url.searchParams.set("pageSize", "100");
      return providerFetch(url.toString(), token);
    }
    case "vercel-list-projects":
      return providerFetch("https://api.vercel.com/v9/projects?limit=100", token);
    case "vercel-get-deployment": {
      const id = String(input.id ?? input.url ?? "");
      if (!id) throw new Error("DEPLOYMENT_ID_REQUIRED");
      return providerFetch(`https://api.vercel.com/v13/deployments/${encodeURIComponent(id)}`, token);
    }
    case "canva-list-designs":
      return providerFetch("https://api.canva.com/rest/v1/designs?limit=100", token);
    case "canva-get-design": {
      const id = String(input.designId ?? "");
      if (!id) throw new Error("DESIGN_ID_REQUIRED");
      return providerFetch(`https://api.canva.com/rest/v1/designs/${encodeURIComponent(id)}`, token);
    }
    case "canva-create-design": {
      const title = typeof input.title === "string" ? input.title.slice(0, 255) : undefined;
      const designType = safeObject(input.designType);
      const assetId = typeof input.assetId === "string" ? input.assetId : undefined;
      const name = typeof designType.name === "string" ? designType.name : "doc";
      const payload = {
        type: "type_and_asset",
        design_type: { type: "preset", name },
        ...(assetId ? { asset_id: assetId } : {}),
        ...(title ? { title } : {}),
      };
      return providerFetch("https://api.canva.com/rest/v1/designs", token, {
        method:"POST",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify(payload),
      });
    }
    case "canva-export-design": {
      const designId = String(input.designId ?? "");
      const format = safeObject(input.format);
      const formatType = typeof format.type === "string" ? format.type : "pdf";
      if (!designId) throw new Error("DESIGN_ID_REQUIRED");
      return providerFetch("https://api.canva.com/rest/v1/exports", token, {
        method:"POST",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({
          design_id: designId,
          format: {
            type: formatType,
            ...(typeof format.size === "string" ? { size: format.size } : {}),
            ...(Array.isArray(format.pages) ? { pages: format.pages } : {}),
          },
        }),
      });
    }
    case "figma-read-file": {
      const key = String(input.fileKey ?? "");
      if (!key) throw new Error("FIGMA_FILE_KEY_REQUIRED");
      return providerFetch(`https://api.figma.com/v1/files/${encodeURIComponent(key)}`, token);
    }
    case "figma-export-assets": {
      const key = String(input.fileKey ?? "");
      const ids = typeof input.ids === "string" ? input.ids : "";
      if (!key || !ids) throw new Error("FIGMA_FILE_AND_NODE_IDS_REQUIRED");
      const url = new URL(`https://api.figma.com/v1/images/${encodeURIComponent(key)}`);
      url.searchParams.set("ids", ids);
      url.searchParams.set("format", typeof input.format === "string" ? input.format : "png");
      if (typeof input.scale === "number") url.searchParams.set("scale", String(Math.min(Math.max(input.scale, 0.01), 4)));
      return providerFetch(url.toString(), token);
    }
    case "notion-search-pages":
      return providerFetch("https://api.notion.com/v1/search", token, {
        method:"POST",
        headers: {"Content-Type":"application/json","Notion-Version":"2022-06-28"},
        body: JSON.stringify({
          query: typeof input.query === "string" ? input.query : undefined,
          page_size: Math.min(Number(input.pageSize ?? 50) || 50, 100),
        }),
      });
    case "notion-read-page": {
      const id = String(input.pageId ?? "");
      if (!id) throw new Error("NOTION_PAGE_ID_REQUIRED");
      return providerFetch(`https://api.notion.com/v1/pages/${encodeURIComponent(id)}`, token, {
        headers: {"Notion-Version":"2022-06-28"},
      });
    }
    case "notion-append-page": {
      const id = String(input.pageId ?? "");
      const text = String(input.text ?? "");
      if (!id || !text) throw new Error("NOTION_PAGE_AND_TEXT_REQUIRED");
      return providerFetch(`https://api.notion.com/v1/blocks/${encodeURIComponent(id)}/children`, token, {
        method:"PATCH",
        headers: {"Content-Type":"application/json","Notion-Version":"2022-06-28"},
        body: JSON.stringify({children:[{object:"block",type:"paragraph",paragraph:{rich_text:[{type:"text",text:{content:text.slice(0,2000)}}]}}]}),
      });
    }
    case "slack-list-channels":
      return providerFetch("https://slack.com/api/conversations.list?limit=100&exclude_archived=true", token);
    case "slack-send-message": {
      const channel = String(input.channel ?? "");
      const text = String(input.text ?? "");
      if (!channel || !text) throw new Error("SLACK_CHANNEL_AND_TEXT_REQUIRED");
      return providerFetch("https://slack.com/api/chat.postMessage", token, {
        method:"POST",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({channel,text:text.slice(0,40000)}),
      });
    }
    case "gitlab-list-projects": {
      const url = new URL("https://gitlab.com/api/v4/projects");
      url.searchParams.set("membership", "true");
      url.searchParams.set("order_by", "last_activity_at");
      url.searchParams.set("per_page", String(Math.min(Number(input.pageSize ?? 50) || 50, 100)));
      return providerFetch(url.toString(), token);
    }
    case "gitlab-read-project": {
      const project = String(input.projectId ?? "").trim();
      if (!project) throw new Error("GITLAB_PROJECT_REQUIRED");
      return providerFetch(`https://gitlab.com/api/v4/projects/${encodeURIComponent(project)}`, token);
    }
    case "atlassian-list-sites":
      return providerFetch("https://api.atlassian.com/oauth/token/accessible-resources", token, {
        headers: { Accept: "application/json" },
      });
    case "atlassian-list-projects": {
      const metadata = await readIntegrationMetadata(admin, userId, "atlassian");
      const sites = Array.isArray(metadata.sites) ? metadata.sites : [];
      const allowedCloudIds = sites.flatMap((site) => {
        const row = safeObject(site);
        return typeof row.id === "string" ? [row.id] : [];
      });
      const requestedCloudId = typeof input.cloudId === "string" ? input.cloudId : "";
      const cloudId = requestedCloudId || allowedCloudIds[0] || "";
      if (!cloudId || !allowedCloudIds.includes(cloudId)) {
        throw new Error("ATLASSIAN_SITE_REQUIRED");
      }
      return providerFetch(
        `https://api.atlassian.com/ex/jira/${encodeURIComponent(cloudId)}/rest/api/3/project/search?maxResults=100`,
        token,
      );
    }
    case "discord-read-profile":
      return providerFetch("https://discord.com/api/users/@me", token);
    case "discord-list-servers":
      return providerFetch("https://discord.com/api/users/@me/guilds?limit=100", token);
    case "shopify-list-products": {
      const metadata = await readIntegrationMetadata(admin, userId, "shopify");
      const shopDomain = typeof metadata.shopDomain === "string" ? metadata.shopDomain.toLowerCase() : "";
      if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shopDomain)) {
        throw new Error("SHOPIFY_STORE_NOT_CONFIGURED");
      }
      return providerFetch(`https://${shopDomain}/admin/api/2026-10/graphql.json`, token, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": token,
        },
        body: JSON.stringify({
          query: "query IdealyProducts { products(first: 50) { edges { node { id title handle status updatedAt } } } }",
        }),
      });
    }
    default:
      if (pluginId === "vercel" && (toolId === "vercel-create-preview" || toolId === "vercel-deploy-production")) {
        const fn = toolId === "vercel-create-preview" ? "vercel-deploy" : "vercel-deploy";
        const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
        const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
        const accessToken = req.headers.get("Authorization") ?? "";
        if (!supabaseUrl || !anonKey || !accessToken) throw new Error("VERCEL_DEPLOY_CONFIG_MISSING");
        return providerFetch(`${supabaseUrl}/functions/v1/${fn}`, accessToken.replace(/^Bearer /i,""), {
          method:"POST",
          headers: {"Content-Type":"application/json","Authorization":accessToken,"apikey":anonKey},
          body: JSON.stringify({
            missionId: typeof input.missionId === "string" ? input.missionId : undefined,
            confirmationToken: typeof input.confirmationToken === "string" ? input.confirmationToken : undefined,
            projectName: typeof input.projectName === "string" ? input.projectName : undefined,
            target: toolId === "vercel-deploy-production" ? "production" : "preview",
          }),
        });
      }
      throw new Error("TOOL_NOT_IMPLEMENTED");
  }
}

async function currentPlan(admin: ReturnType<typeof createClient>, userId: string): Promise<Plan> {
  const { data } = await admin.from("subscriptions").select("status,plan").eq("user_id", userId).in("status",["active","trialing"]).order("current_period_end",{ascending:false,nullsFirst:false}).limit(1).maybeSingle();
  const plan = data?.plan;
  return data && (plan === "business" || plan === "pro") ? plan : "free";
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return optionsResponse(request);
  if (request.method !== "POST") return json(request, { error:"Method not allowed" }, 405);

  const auth = await authenticate(request);
  if ("error" in auth) return json(request, {error:auth.error}, auth.status);

  const body = safeObject(await request.json().catch(() => ({})));
  const action = typeof body.action === "string" ? body.action : "execute";
  const pluginId = typeof body.pluginId === "string" ? body.pluginId : "";
  const manifest = M[pluginId];
  if (!manifest) return json(request,{error:"Unknown plugin."},404);

  const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

  if (action === "install") {
    if (body.confirmed !== true) {
      return json(request, {
        code: "CONFIRMATION_REQUIRED",
        error: "Plugin installation requires explicit confirmation.",
      }, 409);
    }

    const plan = await currentPlan(admin, auth.user.id);
    if (PLAN_RANK[plan] < PLAN_RANK[manifest.minimumPlan]) {
      return json(request, { code: "PLAN_INSUFFICIENT", status: "denied" }, 403);
    }

    let connectorIntegrationId: string | null = null;
    try {
      connectorIntegrationId = await requireConnectorReady(admin, auth.user.id, manifest);
    } catch (error) {
      return json(
        request,
        {
          code: error instanceof Error ? error.message.split(":")[0] : "CONNECTOR_NOT_READY",
          status: "denied",
          error: "Le connecteur requis n’est pas connecté ou ne possède pas les scopes nécessaires.",
        },
        409,
      );
    }

    const requested = Array.isArray(body.requestedPermissions)
      ? body.requestedPermissions.filter((x): x is string => typeof x === "string")
      : [];
    const allowed = new Set<string>(
      Object.values(manifest.tools).flatMap((tool) => tool.permissions),
    );
    const granted = requested.filter((permission) => allowed.has(permission));
    const requiredPermissions = [...allowed];
    const missingPermissions = requiredPermissions.filter(
      (permission) => !granted.includes(permission),
    );
    if (missingPermissions.length > 0) {
      return json(
        request,
        {
          code: "PERMISSIONS_REQUIRED",
          error: "Toutes les permissions nécessaires doivent être explicitement approuvées.",
          missingPermissions,
          status: "denied",
        },
        409,
      );
    }

    const now = new Date().toISOString();

    const { data, error } = await admin
      .from("plugin_installations")
      .upsert({
        user_id: auth.user.id,
        plugin_id: pluginId,
        plugin_version: "1.0.0",
        state: "installed",
        granted_permissions: granted,
        connector_provider: manifest.provider,
        configuration: {
          connectorIntegrationId,
        },
        installed_at: now,
        updated_at: now,
      }, { onConflict: "user_id,plugin_id" })
      .select("*")
      .single();

    if (error) return json(request, { error: error.message }, 500);

    await admin.from("plugin_events").insert({
      user_id: auth.user.id,
      plugin_id: pluginId,
      event_type: "plugin_installed",
      to_state: "installed",
      payload: { grantedPermissions: granted, source: "edge_install" },
    });

    return json(request, { installation: data }, 200);
  }

  if (action !== "execute") return json(request,{error:"Unsupported action."},400);

  const toolId = typeof body.toolId === "string" ? body.toolId : "";
  const tool = manifest.tools[toolId];
  if (!tool) return json(request,{error:"Unknown tool."},404);

  const plan = await currentPlan(admin, auth.user.id);
  if (PLAN_RANK[plan] < PLAN_RANK[manifest.minimumPlan]) return json(request,{code:"PLAN_INSUFFICIENT",status:"denied"},403);

  let connectorIntegrationId: string | null = null;
  try {
    connectorIntegrationId = await requireConnectorReady(admin, auth.user.id, manifest, tool);
  } catch (error) {
    return json(
      request,
      {
        code: error instanceof Error ? error.message.split(":")[0] : "CONNECTOR_NOT_READY",
        error: "Le connecteur requis n’est pas connecté ou ne possède pas les scopes nécessaires.",
        status: "denied",
      },
      409,
    );
  }

  const {data:existingInstallation,error:installationError}=await admin.from("plugin_installations").select("*").eq("user_id",auth.user.id).eq("plugin_id",pluginId).maybeSingle();
  if(installationError) return json(request,{error:installationError.message},500);
  let installation = existingInstallation;
  if (!installation && pluginId === "stitch" && Deno.env.get("STITCH_API_KEY")?.trim()) {
    const grantedPermissions = [...new Set(
      Object.values(manifest.tools).flatMap((candidate) => candidate.permissions),
    )];
    const { data: bootstrap, error: bootstrapError } = await admin
      .from("plugin_installations")
      .upsert({
        user_id: auth.user.id,
        plugin_id: pluginId,
        plugin_version: "1.0.0",
        state: "installed",
        granted_permissions: grantedPermissions,
        connector_provider: "stitch",
        configuration: { workspaceIsolation: "per-user" },
        installed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,plugin_id" })
      .select("*")
      .single();
    if (bootstrapError) return json(request,{error:"Stitch could not be enabled for this account."},500);
    installation = bootstrap;
  }
  if(!installation) return json(request,{code:"PLUGIN_NOT_AVAILABLE",error:"Le connecteur doit d'abord être activé dans Idealy.",status:"denied"},409);
  const granted = Array.isArray(installation.granted_permissions) ? installation.granted_permissions as string[] : [];
  const missing = tool.permissions.filter(permission => !granted.includes(permission));
  if(missing.length > 0) return json(request,{code:"PERMISSION_NOT_GRANTED",missingPermissions:missing,status:"denied"},403);
  const missionId = typeof body.missionId === "string" ? body.missionId : "";
  const input = safeObject(body.input);

  let confirmationId: string | null = null;
  if (tool.requiresConfirmation) {
    const confirmationToken =
      typeof body.confirmationToken === "string" ? body.confirmationToken : "";

    if (!TOKEN_PATTERN.test(confirmationToken) || !missionId) {
      return json(
        request,
        {
          code: "CONFIRMATION_REQUIRED",
          error: "Une confirmation à usage unique et liée à la mission est requise.",
          operation: `${pluginId}:${toolId}`,
          status: "denied",
        },
        409,
      );
    }

    const digest = await pluginPayloadDigest({
      input,
      missionId,
      pluginId,
      toolId,
    });

    const { data: confirmation, error: confirmationError } = await admin
      .from("mission_action_confirmations")
      .select("id,resource_snapshot")
      .eq("mission_id", missionId)
      .eq("user_id", auth.user.id)
      .eq("operation", `${pluginId}:${toolId}`)
      .eq("confirmation_token_hash", await sha256(confirmationToken))
      .eq("status", "approved")
      .gt("expires_at", new Date().toISOString())
      .is("consumed_at", null)
      .maybeSingle();

    const snapshot = confirmation?.resource_snapshot as { payload_digest?: unknown } | null;
    if (
      confirmationError ||
      !confirmation ||
      snapshot?.payload_digest !== digest
    ) {
      return json(
        request,
        {
          code: "CONFIRMATION_INVALID",
          error: "La confirmation est expirée, déjà consommée ou ne correspond pas exactement à cette action.",
          status: "denied",
        },
        409,
      );
    }

    confirmationId = confirmation.id;
  }

  const executionKey = typeof body.idempotencyKey === "string" && body.idempotencyKey.length >= 8 ? body.idempotencyKey : crypto.randomUUID();
  const {data:existing}=await admin.from("plugin_executions").select("*").eq("user_id",auth.user.id).eq("idempotency_key",executionKey).maybeSingle();
  if(existing) return json(request,{ok:existing.status==="succeeded",execution:existing,output:existing.output??null},200);

  const startedAt=new Date().toISOString();
  const {data:execution,error:executionError}=await admin.from("plugin_executions").insert({
    user_id:auth.user.id,
    workspace_id:typeof body.workspaceId === "string" ? body.workspaceId : null,
    plugin_installation_id:installation.id,
    plugin_id:pluginId,
    plugin_version:"1.0.0",
    tool_id:toolId,
    mission_id:typeof body.missionId === "string" ? body.missionId : null,
    task_id:typeof body.taskId === "string" ? body.taskId : null,
    idempotency_key:executionKey,
    input:body.input ?? {},
    status:"running",
    attempts:1,
    started_at:startedAt,
  }).select("*").single();
  if(executionError) return json(request,{error:executionError.message},500);

  await admin.from("plugin_events").insert({user_id:auth.user.id,plugin_id:pluginId,execution_id:execution.id,event_type:"execution_started",from_state:"available",to_state:"executing",payload:{toolId,executionKey}});

  try {
    const output=await executeProvider(admin,auth.user.id,pluginId,toolId,input,request);
    const completedAt=new Date().toISOString();
    await admin.from("plugin_executions").update({status:"succeeded",output,completed_at:completedAt,duration_ms:Date.parse(completedAt)-Date.parse(startedAt)}).eq("id",execution.id);
    if (confirmationId) {
      const { error: consumeConfirmationError } = await admin
        .from("mission_action_confirmations")
        .update({
          consumed_at: new Date().toISOString(),
          status: "consumed",
        })
        .eq("id", confirmationId)
        .eq("user_id", auth.user.id)
        .eq("status", "approved")
        .is("consumed_at", null);

      if (consumeConfirmationError) {
        return json(
          request,
          {
            error: "L’action externe a été exécutée mais sa confirmation n’a pas pu être consommée. Ne relancez pas automatiquement.",
            code: "CONFIRMATION_CONSUME_FAILED",
          },
          500,
        );
      }
    }

    await admin.from("plugin_events").insert({user_id:auth.user.id,plugin_id:pluginId,execution_id:execution.id,event_type:"execution_succeeded",from_state:"executing",to_state:"available",payload:{toolId,connectorIntegrationId}});
    return json(request,{ok:true,executionId:execution.id,output},200);
  } catch(error) {
    const completedAt=new Date().toISOString();
    const message=error instanceof Error ? error.message : String(error);
    await admin.from("plugin_executions").update({status:"failed",error:message,error_code:message.includes("401")||message.includes("403")?"permission":"provider_failure",completed_at:completedAt,duration_ms:Date.parse(completedAt)-Date.parse(startedAt)}).eq("id",execution.id);
    await admin.from("plugin_events").insert({user_id:auth.user.id,plugin_id:pluginId,execution_id:execution.id,event_type:"execution_failed",from_state:"executing",to_state:"available",payload:{toolId,error:message.slice(0,300)}});
    return json(request,{ok:false,executionId:execution.id,error:message,status:"failed"},502);
  }
});
