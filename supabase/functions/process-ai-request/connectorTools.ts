/**
 * Connector tools exposed to Idealy chat.
 *
 * Only read-only operations are offered here. Mutations remain available in
 * the dedicated PluginToolRunner flow, where the existing one-time mission
 * confirmation gate is enforced by the plugin-engine Edge Function.
 */

export type ConnectorToolSpec = {
  name: string;
  pluginId: string;
  toolId: string;
  connectorId: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties: false;
  };
};

const textField = (description: string) => ({
  type: "string",
  minLength: 1,
  maxLength: 240,
  description,
});

const TOOL_CATALOG: Record<string, ConnectorToolSpec[]> = {
  github: [
    {
      name: "idealy_github_list_repositories",
      pluginId: "github",
      connectorId: "github",
      toolId: "github-list-repositories",
      description:
        "List repositories accessible to the user's connected GitHub account. Use this when the user asks about their repositories or wants Idealy to select a repository.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "idealy_github_read_repository",
      pluginId: "github",
      connectorId: "github",
      toolId: "github-read-repository",
      description:
        "Read metadata for one repository the connected GitHub account can access.",
      parameters: {
        type: "object",
        properties: {
          owner: textField("Repository owner or organization."),
          repo: textField("Repository name."),
        },
        required: ["owner", "repo"],
        additionalProperties: false,
      },
    },
  ],
  google: [
    {
      name: "idealy_google_drive_list_files",
      pluginId: "google-drive",
      connectorId: "google",
      toolId: "google-drive-list-drive-files",
      description:
        "Search or list files visible to the user's connected Google Drive account.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            maxLength: 500,
            description: "Optional Google Drive query.",
          },
          pageSize: { type: "integer", minimum: 1, maximum: 100 },
        },
        additionalProperties: false,
      },
    },
    {
      name: "idealy_google_drive_read_file_metadata",
      pluginId: "google-drive",
      connectorId: "google",
      toolId: "google-drive-read-drive-metadata",
      description:
        "Read metadata for a specific Google Drive file by its file ID.",
      parameters: {
        type: "object",
        properties: { fileId: textField("Google Drive file ID.") },
        required: ["fileId"],
        additionalProperties: false,
      },
    },
  ],
  "google-drive": [],
  vercel: [
    {
      name: "idealy_vercel_list_projects",
      pluginId: "vercel",
      connectorId: "vercel",
      toolId: "vercel-list-projects",
      description:
        "List projects belonging to the user's connected Vercel account.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "idealy_vercel_get_deployment",
      pluginId: "vercel",
      connectorId: "vercel",
      toolId: "vercel-get-deployment",
      description:
        "Read the status and metadata of a deployment by deployment ID or URL.",
      parameters: {
        type: "object",
        properties: { id: textField("Vercel deployment ID or URL.") },
        required: ["id"],
        additionalProperties: false,
      },
    },
  ],
  canva: [
    {
      name: "idealy_canva_list_designs",
      pluginId: "canva",
      connectorId: "canva",
      toolId: "canva-list-designs",
      description:
        "List designs available in the user's connected Canva account.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "idealy_canva_get_design",
      pluginId: "canva",
      connectorId: "canva",
      toolId: "canva-get-design",
      description: "Read metadata for a Canva design by its design ID.",
      parameters: {
        type: "object",
        properties: { designId: textField("Canva design ID.") },
        required: ["designId"],
        additionalProperties: false,
      },
    },
  ],
  figma: [
    {
      name: "idealy_figma_read_file",
      pluginId: "figma",
      connectorId: "figma",
      toolId: "figma-read-file",
      description:
        "Read a Figma file the user has authorized. Use a file key supplied by the user or discovered in their shared links.",
      parameters: {
        type: "object",
        properties: { fileKey: textField("Figma file key.") },
        required: ["fileKey"],
        additionalProperties: false,
      },
    },
    {
      name: "idealy_figma_export_assets",
      pluginId: "figma",
      connectorId: "figma",
      toolId: "figma-export-assets",
      description:
        "Export image assets from authorized nodes in a Figma file. This reads and exports approved assets but does not modify the source file.",
      parameters: {
        type: "object",
        properties: {
          fileKey: textField("Figma file key."),
          ids: textField("Comma-separated Figma node IDs."),
          format: { type: "string", enum: ["png", "jpg", "svg", "pdf"] },
          scale: { type: "number", minimum: 0.01, maximum: 4 },
        },
        required: ["fileKey", "ids"],
        additionalProperties: false,
      },
    },
  ],
  notion: [
    {
      name: "idealy_notion_search_pages",
      pluginId: "notion",
      connectorId: "notion",
      toolId: "notion-search-pages",
      description:
        "Search pages in the user's connected Notion workspace.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", maxLength: 500 },
          pageSize: { type: "integer", minimum: 1, maximum: 100 },
        },
        additionalProperties: false,
      },
    },
    {
      name: "idealy_notion_read_page",
      pluginId: "notion",
      connectorId: "notion",
      toolId: "notion-read-page",
      description: "Read metadata for a Notion page by page ID.",
      parameters: {
        type: "object",
        properties: { pageId: textField("Notion page ID.") },
        required: ["pageId"],
        additionalProperties: false,
      },
    },
  ],
  slack: [
    {
      name: "idealy_slack_list_channels",
      pluginId: "slack",
      connectorId: "slack",
      toolId: "slack-list-channels",
      description:
        "List channels available to the user's connected Slack workspace. This does not send messages.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  ],
  "google-cloud": [
    {
      name: "idealy_google_cloud_list_projects",
      pluginId: "google-cloud",
      connectorId: "google-cloud",
      toolId: "google-cloud-list-gcp-resources",
      description:
        "List Google Cloud projects visible to the user's connected Google account. This is read-only.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  ],
  supabase: [
    {
      name: "idealy_supabase_list_projects",
      pluginId: "supabase",
      connectorId: "supabase",
      toolId: "supabase-list-projects",
      description:
        "List Supabase projects accessible to the user's connected Supabase account.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "idealy_supabase_list_organizations",
      pluginId: "supabase",
      connectorId: "supabase",
      toolId: "supabase-list-organizations",
      description:
        "List organizations accessible to the user's connected Supabase account.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  ],
  gitlab: [
    {
      name: "idealy_gitlab_list_projects",
      pluginId: "gitlab",
      connectorId: "gitlab",
      toolId: "gitlab-list-projects",
      description:
        "List GitLab projects the connected account can access. This is read-only.",
      parameters: {
        type: "object",
        properties: { pageSize: { type: "integer", minimum: 1, maximum: 100 } },
        additionalProperties: false,
      },
    },
    {
      name: "idealy_gitlab_read_project",
      pluginId: "gitlab",
      connectorId: "gitlab",
      toolId: "gitlab-read-project",
      description: "Read metadata for a GitLab project by its ID or URL-encoded path.",
      parameters: {
        type: "object",
        properties: { projectId: textField("GitLab project ID or URL-encoded path.") },
        required: ["projectId"],
        additionalProperties: false,
      },
    },
  ],
  atlassian: [
    {
      name: "idealy_atlassian_list_sites",
      pluginId: "atlassian",
      connectorId: "atlassian",
      toolId: "atlassian-list-sites",
      description: "List Jira and Confluence sites authorized by the connected account.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "idealy_atlassian_list_projects",
      pluginId: "atlassian",
      connectorId: "atlassian",
      toolId: "atlassian-list-projects",
      description: "List Jira projects in an authorized Atlassian site.",
      parameters: {
        type: "object",
        properties: { cloudId: textField("Atlassian site cloud ID returned by the site list tool.") },
        additionalProperties: false,
      },
    },
  ],
  discord: [
    {
      name: "idealy_discord_read_profile",
      pluginId: "discord",
      connectorId: "discord",
      toolId: "discord-read-profile",
      description: "Read the profile of the user's connected Discord account.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "idealy_discord_list_servers",
      pluginId: "discord",
      connectorId: "discord",
      toolId: "discord-list-servers",
      description: "List Discord servers that the connected user belongs to.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  ],
  shopify: [
    {
      name: "idealy_shopify_list_products",
      pluginId: "shopify",
      connectorId: "shopify",
      toolId: "shopify-list-products",
      description: "List products from the user's connected Shopify store. This is read-only.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  ],
  stitch: [
    {
      name: "idealy_stitch_list_projects",
      pluginId: "stitch",
      connectorId: "stitch",
      toolId: "stitch-list-projects",
      description: "List this user's private Idealy workspace in Google Stitch.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "idealy_stitch_list_screens",
      pluginId: "stitch",
      connectorId: "stitch",
      toolId: "stitch-list-screens",
      description: "List screens in this user's private Idealy Stitch workspace.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  ],
};

const ALLOWED_CONNECTORS = new Set(Object.keys(TOOL_CATALOG));

export function normalizeSelectedConnectorIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const selected = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const id = entry.trim().toLowerCase();
    if (!ALLOWED_CONNECTORS.has(id)) continue;
    if (id === "google-drive") selected.add("google");
    else selected.add(id);
  }
  return [...selected].slice(0, 8);
}

export function getSelectedConnectorToolSpecs(
  connectorIds: readonly string[],
): ConnectorToolSpec[] {
  const selected = new Set(normalizeSelectedConnectorIds(connectorIds));
  return [...selected].flatMap((id) => TOOL_CATALOG[id] ?? []);
}

export function toProviderToolDefinitions(specs: readonly ConnectorToolSpec[]) {
  return specs.map((spec) => ({
    type: "function" as const,
    function: {
      name: spec.name,
      description: spec.description,
      parameters: spec.parameters,
    },
  }));
}

export function findConnectorToolSpec(
  name: string,
  specs: readonly ConnectorToolSpec[],
): ConnectorToolSpec | undefined {
  return specs.find((spec) => spec.name === name);
}

export async function executeConnectorTool(input: {
  spec: ConnectorToolSpec;
  arguments: Record<string, unknown>;
  accessToken: string;
  supabaseUrl: string;
  apiKey: string;
  signal: AbortSignal;
}) {
  const supabaseUrl = input.supabaseUrl.trim().replace(/\/+$/, "");
  const apiKey = input.apiKey.trim();

  if (!supabaseUrl || !apiKey || !input.accessToken) {
    return {
      status: "unconfigured",
      code: "PLUGIN_ENGINE_CONFIG_MISSING",
      message: "Le moteur de connecteurs n'est pas configuré pour cette session.",
    };
  }

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/plugin-engine`, {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        apikey: apiKey,
        "Content-Type": "application/json",
        "x-client-info": "idealy-chat-connector",
      },
      body: JSON.stringify({
        action: "execute",
        pluginId: input.spec.pluginId,
        toolId: input.spec.toolId,
        input: input.arguments,
        idempotencyKey: crypto.randomUUID(),
      }),
      signal: AbortSignal.any([input.signal, AbortSignal.timeout(18_000)]),
    });

    const payload = (await response.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (!response.ok || payload?.ok !== true) {
      const code =
        typeof payload?.code === "string"
          ? payload.code
          : `PLUGIN_HTTP_${response.status}`;
      const message =
        typeof payload?.error === "string"
          ? payload.error
          : typeof payload?.message === "string"
            ? payload.message
            : `Le connecteur a répondu avec le statut ${response.status}.`;
      return { status: "error", code, message };
    }

    const output = payload.output ?? null;
    const encoded = JSON.stringify(output);
    if (encoded.length > 55_000) {
      return {
        status: "error",
        code: "CONNECTOR_RESULT_TOO_LARGE",
        message:
          "Le connecteur a renvoyé trop de données. Réduis la recherche ou cible un élément précis.",
      };
    }
    return { status: "success", output };
  } catch (error) {
    return {
      status: "error",
      code:
        error instanceof Error && error.name === "TimeoutError"
          ? "CONNECTOR_TIMEOUT"
          : "CONNECTOR_UNAVAILABLE",
      message:
        error instanceof Error && error.name === "TimeoutError"
          ? "Le connecteur a dépassé le délai autorisé. Aucun changement n'a été effectué."
          : "Le connecteur est momentanément indisponible. Aucun résultat n'a été inventé.",
    };
  }
}
