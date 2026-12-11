import type { ConnectorDefinition } from "../components/connectors/default-connectors";

/** Keep in sync with the executable connector manifest in plugin-engine. */
export const CHAT_EXECUTABLE_CONNECTOR_IDS = new Set([
  "canva",
  "exa",
  "fal",
  "figma",
  "github",
  "gitlab",
  "google",
  "google-cloud",
  "google-drive",
  "atlassian",
  "discord",
  "notion",
  "pexels",
  "shopify",
  "slack",
  "stitch",
  "stripe",
  "supabase",
  "vercel",
]);

export type PublicConnectorDefinition = {
  auth: "oauth2" | "api-key" | "service-account" | "managed";
  availability: "catalog" | "planned" | "configured" | "deprecated";
  category: "design" | "code" | "deploy" | "data" | "communication" | "billing";
  description: string;
  id: string;
  label: string;
  operations: Array<{
    capability?: string;
    description?: string;
    id: string;
    label: string;
    risk: "read" | "write" | "publish" | "financial";
  }>;
  requiresServerConfiguration: boolean;
};

export function toUiConnectorDefinition(
  item: PublicConnectorDefinition,
  categoryLabel: (category: "all" | "dev" | "data" | "productivity") => string
): ConnectorDefinition {
  const category =
    item.category === "code" || item.category === "deploy"
      ? "dev"
      : item.category === "data" || item.category === "billing"
        ? "data"
        : "productivity";

  return {
    auth: item.auth,
    availability: item.availability,
    available: false,
    category,
    categoryLabel: categoryLabel(category),
    configurationRequired: item.requiresServerConfiguration,
    description: item.description,
    id: item.id,
    installed: false,
    name: item.label,
    status:
      item.availability === "planned" ? "planned" : "configuration_required",
    tools: item.operations.map((operation) => ({
      description: operation.description,
      id: operation.id,
      label: operation.label,
      risk:
        operation.risk === "read"
          ? "low"
          : operation.risk === "financial"
            ? "high"
            : "medium",
    })),
    version: "1.0.0",
  };
}
