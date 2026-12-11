export type ConnectorStatus =
  | "available"
  | "configuration_required"
  | "unavailable"
  | "planned"
  | "not_connected"
  | "connecting"
  | "connected"
  | "expired"
  | "configuration_required"
  | "error"
  | "unavailable";

export interface ConnectorDefinition {
  accountLabel?: string;
  auth?: "oauth2" | "api-key" | "service-account" | "managed";
  availability?: "catalog" | "planned" | "configured" | "deprecated";
  available: boolean;
  category: "dev" | "data" | "ai" | "productivity";
  categoryLabel: string;
  configurationRequired: boolean;
  missingRequirements?: string[];
  description: string;
  docUrl?: string;
  id: string;
  installed: boolean;
  name: string;
  status?: ConnectorStatus;
  tools: Array<{
    id: string;
    label: string;
    risk: "low" | "medium" | "high";
    description?: string;
  }>;
  version: string;
}

/** Display metadata only; connection state always comes from the authenticated backend. */
export const DEFAULT_CONNECTORS_CATALOG: ConnectorDefinition[] = [
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "dev",
    categoryLabel: "Development",
    configurationRequired: false,
    description:
      "Connect a GitHub account to work with repositories and pull requests.",
    docUrl: "https://docs.github.com/apps/oauth-apps",
    id: "github",
    installed: false,
    name: "GitHub",
    tools: [
      {
        id: "github-list-repositories",
        label: "List repositories",
        risk: "low",
      },
      {
        id: "github-read-repository",
        label: "Read a selected repository",
        risk: "low",
      },
      { id: "github-create-branch", label: "Create a branch", risk: "medium" },
      {
        id: "github-open-pull-request",
        label: "Open a pull request",
        risk: "medium",
      },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "dev",
    categoryLabel: "Development",
    configurationRequired: false,
    description:
      "Connect Vercel to inspect projects and manage confirmed deployments.",
    docUrl: "https://vercel.com/docs/integrations",
    id: "vercel",
    installed: false,
    name: "Vercel",
    tools: [
      { id: "vercel-list-projects", label: "List projects", risk: "low" },
      { id: "vercel-get-deployment", label: "Check a deployment", risk: "low" },
      {
        id: "vercel-deploy-production",
        label: "Deploy a project",
        risk: "high",
      },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "data",
    categoryLabel: "Design",
    configurationRequired: false,
    description:
      "Connect Figma to read files and export approved design assets.",
    docUrl: "https://www.figma.com/developers/api",
    id: "figma",
    installed: false,
    name: "Figma",
    tools: [
      { id: "figma-read-file", label: "Read an authorized file", risk: "low" },
      { id: "figma-export-assets", label: "Export design assets", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "productivity",
    categoryLabel: "Design",
    configurationRequired: false,
    description:
      "Connect Canva to find, create, and export designs with confirmation.",
    docUrl: "https://www.canva.dev/docs/connect/",
    id: "canva",
    installed: false,
    name: "Canva",
    tools: [
      { id: "canva-list-designs", label: "List designs", risk: "low" },
      { id: "canva-get-design", label: "Read a design", risk: "low" },
      { id: "canva-create-design", label: "Create a design", risk: "medium" },
      { id: "canva-export-design", label: "Export a design", risk: "medium" },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "data",
    categoryLabel: "Files",
    configurationRequired: false,
    description: "Connect Google Drive to use the files you authorize.",
    docUrl: "https://developers.google.com/identity/protocols/oauth2",
    id: "google",
    installed: false,
    name: "Google Drive",
    tools: [
      {
        id: "google-drive-list-drive-files",
        label: "List authorized files",
        risk: "low",
      },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "productivity",
    categoryLabel: "Productivity",
    configurationRequired: false,
    description: "Connect a Notion workspace to work with pages you authorize.",
    docUrl: "https://developers.notion.com/docs/authorization",
    id: "notion",
    installed: false,
    name: "Notion",
    tools: [
      {
        id: "notion-search-pages",
        label: "Search authorized pages",
        risk: "low",
      },
      { id: "notion-read-page", label: "Read a page", risk: "low" },
      {
        id: "notion-append-page",
        label: "Add content to a page",
        risk: "medium",
      },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "productivity",
    categoryLabel: "Productivity",
    configurationRequired: false,
    description:
      "Connect a Slack workspace to access approved workspace actions.",
    docUrl: "https://api.slack.com/authentication/oauth-v2",
    id: "slack",
    installed: false,
    name: "Slack",
    tools: [
      { id: "slack-list-channels", label: "List channels", risk: "low" },
      { id: "slack-send-message", label: "Send a message", risk: "high" },
    ],
    version: "1.0.0",
  },
  {
    auth: "managed",
    availability: "configured",
    available: false,
    category: "data",
    categoryLabel: "Billing",
    configurationRequired: true,
    description:
      "Read Idealy billing status through the secured server integration.",
    docUrl: "https://docs.stripe.com/api",
    id: "stripe",
    installed: false,
    name: "Stripe",
    tools: [
      {
        id: "read-subscription",
        label: "Read current subscription",
        risk: "low",
      },
      { id: "read-invoice", label: "Read an invoice", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "dev",
    categoryLabel: "Development",
    configurationRequired: false,
    description:
      "Connect your Google Cloud account to inspect projects and cloud resources.",
    docUrl: "https://cloud.google.com/docs",
    id: "google-cloud",
    installed: false,
    name: "Google Cloud",
    tools: [
      { id: "list-gcp-resources", label: "List cloud resources", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "data",
    categoryLabel: "Files",
    configurationRequired: true,
    description:
      "Connect an existing PostgreSQL database through the secure server runtime.",
    docUrl: "https://www.postgresql.org/docs/",
    id: "postgres",
    installed: false,
    name: "PostgreSQL",
    tools: [{ id: "query-db", label: "Run read-only queries", risk: "low" }],
    version: "1.0.0",
  },
  {
    auth: "api-key",
    availability: "configured",
    available: false,
    category: "data",
    categoryLabel: "Files",
    configurationRequired: true,
    description: "Search the web and retrieve sourced documentation and facts.",
    docUrl: "https://exa.ai/docs",
    id: "exa",
    installed: false,
    name: "Exa Semantic Search",
    tools: [
      { id: "web-search", label: "Search the semantic web", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "api-key",
    availability: "configured",
    available: false,
    category: "productivity",
    categoryLabel: "Productivity",
    configurationRequired: true,
    description:
      "Generate images through the server-configured Fal.ai service.",
    docUrl: "https://fal.ai/models/fal-ai/flux/schnell",
    id: "fal",
    installed: false,
    name: "Fal.ai Flux.1",
    tools: [
      { id: "generate-image", label: "Generate an image", risk: "medium" },
    ],
    version: "1.0.0",
  },
  {
    auth: "api-key",
    availability: "configured",
    available: false,
    category: "productivity",
    categoryLabel: "Productivity",
    configurationRequired: true,
    description:
      "Search licensed stock photos and add only the images you choose.",
    docUrl: "https://www.pexels.com/api/documentation/",
    id: "pexels",
    installed: false,
    name: "Pexels",
    tools: [
      { id: "search-stock-photos", label: "Search stock photos", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "data",
    categoryLabel: "Files",
    configurationRequired: false,
    description:
      "Connect your Supabase account to inspect authorized projects.",
    docUrl:
      "https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration",
    id: "supabase",
    installed: false,
    name: "Supabase",
    tools: [
      { id: "supabase-list-projects", label: "List projects", risk: "low" },
      {
        id: "supabase-list-organizations",
        label: "List organizations",
        risk: "low",
      },
      { id: "read-mission", label: "Read a user mission", risk: "low" },
      { id: "read-mission-files", label: "Read mission files", risk: "low" },
      {
        id: "append-mission-event",
        label: "Append a mission event",
        risk: "medium",
      },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "dev",
    categoryLabel: "Development",
    configurationRequired: false,
    description: "Connect GitLab to read your projects and repositories.",
    docUrl: "https://docs.gitlab.com/api/oauth2/",
    id: "gitlab",
    installed: false,
    name: "GitLab",
    tools: [
      { id: "gitlab-list-projects", label: "List projects", risk: "low" },
      { id: "gitlab-read-project", label: "Read a project", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "productivity",
    categoryLabel: "Productivity",
    configurationRequired: false,
    description: "Connect Atlassian to find your sites and Jira projects.",
    docUrl:
      "https://developer.atlassian.com/cloud/oauth/getting-started/implementing-oauth-3lo/",
    id: "atlassian",
    installed: false,
    name: "Atlassian",
    tools: [
      { id: "atlassian-list-sites", label: "List sites", risk: "low" },
      {
        id: "atlassian-list-projects",
        label: "List Jira projects",
        risk: "low",
      },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "productivity",
    categoryLabel: "Productivity",
    configurationRequired: false,
    description: "Connect Discord to view your profile and servers.",
    docUrl: "https://docs.discord.com/developers/topics/oauth2",
    id: "discord",
    installed: false,
    name: "Discord",
    tools: [
      { id: "discord-read-profile", label: "Read profile", risk: "low" },
      { id: "discord-list-servers", label: "List servers", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "oauth2",
    availability: "configured",
    available: false,
    category: "data",
    categoryLabel: "Files",
    configurationRequired: false,
    description: "Connect a Shopify store to inspect its products.",
    docUrl:
      "https://shopify.dev/docs/apps/build/authentication-authorization/authenticate-standalone-apps",
    id: "shopify",
    installed: false,
    name: "Shopify",
    tools: [
      { id: "shopify-list-products", label: "List products", risk: "low" },
    ],
    version: "1.0.0",
  },
  {
    auth: "api-key",
    availability: "configured",
    available: false,
    category: "ai",
    categoryLabel: "Design",
    configurationRequired: true,
    description:
      "Use your server-connected Google Stitch workspace for UI design.",
    docUrl: "https://github.com/google-labs-code/stitch-sdk",
    id: "stitch",
    installed: false,
    name: "Google Stitch",
    tools: [
      { id: "stitch-list-projects", label: "List projects", risk: "low" },
      { id: "stitch-list-screens", label: "List screens", risk: "low" },
      {
        id: "stitch-generate-screen",
        label: "Generate a screen",
        risk: "medium",
      },
    ],
    version: "1.0.0",
  },
];
