import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  getSelectedConnectorToolSpecs,
  normalizeSelectedConnectorIds,
  toProviderToolDefinitions,
} from "../supabase/functions/process-ai-request/connectorTools.ts";

const selected = normalizeSelectedConnectorIds([
  "github",
  "google-drive",
  "google",
  "vercel",
  "canva",
  "figma",
  "notion",
  "slack",
  "stripe",
  "unknown-provider",
]);

assert.deepEqual(selected, [
  "github",
  "google",
  "vercel",
  "canva",
  "figma",
  "notion",
  "slack",
]);

const githubOnly = getSelectedConnectorToolSpecs(["github"]);
assert.deepEqual(
  githubOnly.map((tool) => tool.toolId),
  ["github-list-repositories", "github-read-repository"],
  "Only the connector selected by the user may add tool definitions."
);

const googleAlias = getSelectedConnectorToolSpecs(["google-drive"]);
assert.ok(googleAlias.length > 0);
assert.ok(googleAlias.every((tool) => tool.pluginId === "google-drive"));

const newlyExecutableConnectorTools: Record<string, string[]> = {
  "google-cloud": ["google-cloud-list-gcp-resources"],
  supabase: ["supabase-list-projects", "supabase-list-organizations"],
  gitlab: ["gitlab-list-projects", "gitlab-read-project"],
  atlassian: ["atlassian-list-sites", "atlassian-list-projects"],
  discord: ["discord-read-profile", "discord-list-servers"],
  shopify: ["shopify-list-products"],
  stitch: ["stitch-list-projects", "stitch-list-screens"],
};
for (const [connectorId, expectedToolIds] of Object.entries(
  newlyExecutableConnectorTools
)) {
  assert.deepEqual(
    getSelectedConnectorToolSpecs([connectorId]).map((tool) => tool.toolId),
    expectedToolIds,
    `${connectorId} must expose its implemented read-only tools to chat.`
  );
}

const allTools = getSelectedConnectorToolSpecs(selected);
assert.equal(
  allTools.length,
  13,
  "The chat exposes the expected read-only connector operations."
);

const forbiddenMutation =
  /(create-branch|open-pull-request|create-preview|deploy-production|create-design|export-design|append-page|send-message|append-mission-event)/i;
assert.ok(
  allTools.every((tool) => !forbiddenMutation.test(tool.toolId)),
  "Mutating and publishing operations must stay outside automatic chat tool calling."
);

const providerDefinitions = toProviderToolDefinitions(allTools);
assert.equal(providerDefinitions.length, allTools.length);
assert.ok(
  providerDefinitions.every(
    (definition) =>
      definition.type === "function" &&
      definition.function.parameters.additionalProperties === false
  )
);

const read = (path: string) =>
  readFileSync(resolve(process.cwd(), path), "utf8");
const composer = read("sidealy/src/components/chat/Composer.tsx");
const messageItem = read("sidealy/src/components/chat/MessageItem.tsx");
const messageTypes = read("sidealy/src/types/index.ts");
const remote = read("sidealy/src/services/assistantRemote.ts");
const apiRoute = read("app/(chat)/api/chat/route.ts");
const edgeIndex = read("supabase/functions/process-ai-request/index.ts");
const toolCalling = read(
  "supabase/functions/process-ai-request/toolCalling.ts"
);
const connectorRuntime = read(
  "supabase/functions/process-ai-request/connectorTools.ts"
);
const pluginEngine = read("supabase/functions/plugin-engine/index.ts");

assert.doesNotMatch(
  composer,
  /\[Active connectors:/,
  "Connector names must never be injected into prompt text."
);
assert.match(
  composer,
  /connectors:\s*attachedConnectors/,
  "Selected connectors must be sent as request metadata."
);
assert.match(
  composer,
  /\/api\/idealy\/connectors\/status/,
  "The composer must query live connector status."
);
assert.match(
  messageTypes,
  /connectors\?:\s*string\[\]/,
  "The selected connector IDs must persist on the user message."
);
assert.match(
  messageItem,
  /data-connector-id/,
  "The sent message must render the selected connector's brand icon."
);
assert.match(
  messageItem,
  /connectorActivities/,
  "The assistant response must display real connector action activity."
);
assert.match(
  remote,
  /"connectorAction"/,
  "The streaming adapter must accept connector activity events."
);
assert.match(
  apiRoute,
  /connectors:\s*selectedConnectors/,
  "The Next chat route must forward selected connector IDs."
);
assert.match(
  edgeIndex,
  /normalizeSelectedConnectorIds/,
  "The Edge request must validate the connector allowlist."
);
assert.match(
  toolCalling,
  /executeConnectorTool/,
  "Model tool calls must reach the connector executor."
);
assert.match(
  connectorRuntime,
  /functions\/v1\/plugin-engine/,
  "Connector execution must pass through the server plugin engine."
);
assert.match(
  connectorRuntime,
  /Authorization:\s*`Bearer \$\{input\.accessToken\}`/,
  "The user's Supabase JWT must authorize connector calls."
);
assert.match(
  pluginEngine,
  /plugin_installations/,
  "The plugin engine must check explicit plugin installation."
);
assert.match(
  pluginEngine,
  /tool\.requiresConfirmation/,
  "Mutating operations must retain their confirmation gate."
);
assert.match(
  pluginEngine,
  /confirmationToken/,
  "Mutating operations must use the one-time confirmation token."
);

console.log(
  "Chat connector contract passed: selection, icons, read-only tools, authenticated plugin routing and write confirmation."
);
