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
    available: false,
    category: "dev",
    categoryLabel: "Development",
    configurationRequired: false,
    description: "Connect a GitHub account to work with repositories and pull requests.",
    docUrl: "https://docs.github.com/apps/oauth-apps",
    id: "github",
    installed: false,
    name: "GitHub",
    tools: [
      { id: "github-list-repositories", label: "List repositories", risk: "low" },
      { id: "github-read-repository", label: "Read a selected repository", risk: "low" },
      { id: "github-create-branch", label: "Create a branch", risk: "medium" },
      { id: "github-open-pull-request", label: "Open a pull request", risk: "medium" },
    ],
    version: "1.0.0",
  },
  {
    available: false,
    category: "dev",
    categoryLabel: "Development",
    configurationRequired: false,
    description: "Connect Vercel to inspect projects and manage confirmed deployments.",
    docUrl: "https://vercel.com/docs/integrations",
    id: "vercel",
    installed: false,
    name: "Vercel",
    tools: [
      { id: "vercel-list-projects", label: "List projects", risk: "low" },
      { id: "vercel-get-deployment", label: "Check a deployment", risk: "low" },
      { id: "vercel-deploy-production", label: "Deploy a project", risk: "high" },
    ],
    version: "1.0.0",
  },
  {
    available: false,
    category: "data",
    categoryLabel: "Design",
    configurationRequired: false,
    description: "Connect Figma to read files and export approved design assets.",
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
    available: false,
    category: "productivity",
    categoryLabel: "Design",
    configurationRequired: false,
    description: "Connect Canva to find, create, and export designs with confirmation.",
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
    available: false,
    category: "data",
    categoryLabel: "Files",
    configurationRequired: false,
    description: "Connect Google Drive to use the files you authorize.",
    docUrl: "https://developers.google.com/identity/protocols/oauth2",
    id: "google",
    installed: false,
    name: "Google Drive",
    tools: [{ id: "google-drive-list-drive-files", label: "List authorized files", risk: "low" }],
    version: "1.0.0",
  },
  {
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
      { id: "notion-search-pages", label: "Search authorized pages", risk: "low" },
      { id: "notion-read-page", label: "Read a page", risk: "low" },
      { id: "notion-append-page", label: "Add content to a page", risk: "medium" },
    ],
    version: "1.0.0",
  },
  {
    available: false,
    category: "productivity",
    categoryLabel: "Productivity",
    configurationRequired: false,
    description: "Connect a Slack workspace to access approved workspace actions.",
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
];
