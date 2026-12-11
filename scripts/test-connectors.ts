import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  filterConnectorCatalog,
  getConnectorDefinition,
  listConnectorDefinitions,
  toPublicConnectorDefinition,
} from "../lib/idealy/connectors";
import { DEFAULT_CONNECTORS_CATALOG } from "../sidealy/src/components/connectors/default-connectors";
import { CHAT_EXECUTABLE_CONNECTOR_IDS } from "../sidealy/src/services/connectors";

async function main() {
  const definitions = listConnectorDefinitions();
  assert(definitions.length >= 8);
  const fallbackIds = DEFAULT_CONNECTORS_CATALOG.map((connector) =>
    connector.id === "google" ? "google-drive" : connector.id
  ).sort((left, right) => left.localeCompare(right));
  assert.deepEqual(
    fallbackIds,
    definitions
      .map((connector) => connector.id)
      .sort((left, right) => left.localeCompare(right)),
    "The offline Sidealy catalog must contain every server connector."
  );

  const [
    catalogRoute,
    imageRoute,
    connectorStatusRoute,
    connectorDisconnectRoute,
    oauthStartRoute,
    vercelStartRoute,
    integrationConnect,
    integrationCallback,
    vercelConnect,
    vercelCallback,
    connectorCatalogComponent,
    connectorCard,
    connectorDetailComponent,
    composer,
    activeChatHook,
    integrationStatusEdge,
    chatRoute,
    processAiRequest,
    edgeToolCalling,
  ] = await Promise.all([
    readFile("app/(chat)/api/idealy/connectors/route.ts", "utf8"),
    readFile("app/api/idealy/images/route.ts", "utf8"),
    readFile("app/api/idealy/connectors/status/route.ts", "utf8"),
    readFile("app/api/idealy/connectors/disconnect/route.ts", "utf8"),
    readFile("app/api/idealy/connectors/start/route.ts", "utf8"),
    readFile("app/api/idealy/connectors/vercel/start/route.ts", "utf8"),
    readFile("supabase/functions/integration-connect/index.ts", "utf8"),
    readFile("supabase/functions/integration-callback/index.ts", "utf8"),
    readFile("supabase/functions/vercel-connect/index.ts", "utf8"),
    readFile("supabase/functions/vercel-callback/index.ts", "utf8"),
    readFile("components/connectors/connector-catalog.tsx", "utf8"),
    readFile("components/connectors/connector-card.tsx", "utf8"),
    readFile("components/connectors/connector-detail-view.tsx", "utf8"),
    readFile("components/chat/multimodal-input.tsx", "utf8"),
    readFile("hooks/use-active-chat.tsx", "utf8"),
    readFile("supabase/functions/integration-status/index.ts", "utf8"),
    readFile("app/(chat)/api/chat/route.ts", "utf8"),
    readFile("supabase/functions/process-ai-request/index.ts", "utf8"),
    readFile("supabase/functions/process-ai-request/toolCalling.ts", "utf8"),
  ]);

  assert.match(
    catalogRoute,
    /connectors\.map\(\s*toPublicConnectorDefinition\s*\)/s
  );
  assert.match(catalogRoute, /Cache-Control.*no-store/);
  assert.match(imageRoute, /getSafeToken\(request\)/);
  assert.match(imageRoute, /checkIpRateLimit/);
  assert.match(connectorStatusRoute, /"pexels"/);
  assert.match(
    connectorStatusRoute,
    /getConnectorDefinition\(canonical\)\?\.runtime === "supabase-edge"/,
    "Only the runtime that executes a connector can declare it ready."
  );
  assert.doesNotMatch(
    connectorStatusRoute,
    /EXA_API_KEY|FAL_KEY|PEXELS_API_KEY|STRIPE_SECRET_KEY/,
    "Vercel credentials must not override Supabase Edge connector readiness."
  );
  assert.match(connectorStatusRoute, /const supabaseUserId =/);
  assert.match(
    connectorStatusRoute,
    /const admin = supabaseUserId \? getSupabaseAdmin\(\) : null;/
  );
  assert.match(
    connectorStatusRoute,
    /if \(accessToken && anonKey\)/,
    "Check Edge secrets first even when the Vercel admin DB fallback is configured."
  );
  assert.doesNotMatch(
    connectorStatusRoute,
    /if \(accessToken && anonKey && !admin\)/,
    "Do not bypass Edge Function readiness just because the admin DB client exists."
  );
  const oauthStorageReadiness = connectorStatusRoute.match(
    /const storageReady = Boolean\(([\s\S]*?)\);/
  )?.[1];
  assert(
    oauthStorageReadiness,
    "OAuth status must check server storage readiness."
  );
  assert.match(oauthStorageReadiness, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(
    oauthStorageReadiness,
    /INTEGRATION_ENCRYPTION_KEY/,
    "Vercel status reads OAuth readiness; the encryption key stays in Supabase Edge Functions."
  );
  assert.match(
    connectorStatusRoute,
    /\.eq\("user_id", supabaseUserId\)/,
    "The service-role lookup must use the authenticated Supabase user UUID."
  );
  assert.doesNotMatch(
    connectorCatalogComponent,
    /VISIBLE_PROVIDERS/,
    "Connector visibility must come from the shared catalog, not a stale allowlist."
  );
  assert.match(
    connectorCatalogComponent,
    /connector\.availability === "deprecated"/
  );
  assert.match(
    connectorCard,
    /connector\.availability === "configured"/,
    "Do not show OAuth actions for connectors that are still planned."
  );
  assert.match(
    composer,
    /entry\.status === "active" \|\| entry\.status === "available"/,
    "The composer must allow configured server-managed connectors."
  );
  assert.match(
    composer,
    /getFirebaseBearerHeaders\(\)/,
    "The composer must forward Firebase identity to the connector status route."
  );
  assert.match(
    composer,
    /credentials: "same-origin"/,
    "The connector status request must retain the same-origin session cookie."
  );
  assert.match(composer, /id: "exa", label: "Exa Search"/);
  assert.match(composer, /id: "fal", label: "Fal AI"/);
  assert.match(composer, /id: "pexels", label: "Pexels"/);
  assert.match(
    composer,
    /\.filter\(\(conn\) => \["exa", "fal", "pexels"\]\.includes\(conn\.id\)\)/,
    "The prompt menu must not offer connected services that the chat request cannot execute."
  );
  assert.match(
    activeChatHook,
    /connectors:[\s\S]*?idealy:active-connectors/,
    "The Next chat transport must send the connectors selected in its composer."
  );
  assert.match(
    connectorDetailComponent,
    /getFirebaseBearerHeaders\(\)/,
    "Connector detail requests must forward Firebase identity."
  );
  assert.match(
    connectorDetailComponent,
    /credentials: "same-origin"/,
    "Connector detail requests must retain the same-origin session cookie."
  );
  for (const provider of ["exa", "fal", "pexels"]) {
    assert.match(
      integrationStatusEdge,
      new RegExp(`case "${provider}"`),
      `The Edge status function must report ${provider} readiness.`
    );
    assert.match(
      chatRoute,
      /connectors:\s*selectedConnectors/,
      "The chat route must carry selected connectors (server and OAuth) into the Edge AI request."
    );
    assert.match(
      chatRoute,
      /selectedServerConnectors/,
      "The chat route must distinguish server-side Exa/Fal/Pexels connectors."
    );
    assert.match(
      processAiRequest,
      /const selectedToolConnectors = Array\.isArray\(input\.connectors\)/,
      "The Edge AI request must validate connector IDs before enabling tools."
    );
    assert.match(
      edgeToolCalling,
      /toolForConnector/,
      "Only the matching Exa, Fal, or Pexels tool should be enabled for an explicit selection."
    );
    assert.match(edgeToolCalling, /return selectedTools\.has\(name\)/);
    assert.match(
      edgeToolCalling,
      /allowedSelectedTools\.has\(call\.function\.name\)/,
      "The executor must reject provider tool calls outside the selected connector."
    );
    assert.doesNotMatch(
      edgeToolCalling,
      /name === "dispatchSubAgents"\s*\|\|\s*selectedTools\.has\(name\)/,
      "Selecting a connector must not also authorize subagent dispatch."
    );
  }

  assert.match(
    processAiRequest,
    /selectedConnectorIds\.length > 0/,
    "Unsupported connector IDs must not enable a paid tool request."
  );
  assert.match(
    processAiRequest,
    /connectors: selectedConnectorIds/,
    "Only normalized connector IDs (server and OAuth plugin allowlists) should be forwarded to tool calling."
  );
  assert.match(
    processAiRequest,
    /CONNECTOR_PROVIDER_UNSUPPORTED/,
    "Anthropic must not silently ignore selected chat connectors."
  );
  assert.match(
    chatRoute,
    /getConnectorFallbackToolNames\(\s*selectedServerConnectors\s*\)/
  );
  assert.match(
    chatRoute,
    /shouldUseIdealyEdgeProvider\(\)\s*\|\|\s*hasSelectedServerConnectors/,
    "Selected connectors must execute through their authoritative Supabase Edge runtime."
  );
  assert.match(chatRoute, /activeTools:[\s\S]*selectedFallbackToolNames/);
  assert.equal(
    (
      chatRoute.match(
        /hasSelectedServerConnectors\s*\?\s*selectedFallbackToolNames/g
      ) ?? []
    ).length,
    2,
    "An empty fallback allowlist must not restore the full tool set."
  );
  assert.doesNotMatch(
    chatRoute,
    /tools:\s*hasSelectedServerConnectors/,
    "Both fallback paths must keep their tool schemas type-safe and rely on activeTools for the allowlist."
  );
  assert.match(
    chatRoute,
    /connectors\.includes\("exa"\)[\s\S]*process\.env\.EXA_API_KEY[\s\S]*process\.env\.EXA_AI_API_KEY/,
    "The direct Exa fallback must require its own Vercel runtime key."
  );
  assert.match(
    chatRoute,
    /connectors\.includes\("fal"\)[\s\S]*process\.env\.FAL_KEY[\s\S]*process\.env\.FAL_AI_API_KEY/,
    "The direct Fal fallback must require its own Vercel runtime key."
  );
  assert.match(
    chatRoute,
    /connectors\.includes\("pexels"\)\s*&&\s*process\.env\.PEXELS_API_KEY/,
    "The direct Pexels fallback must require its own Vercel runtime key."
  );
  assert.match(integrationStatusEdge, /"EXA_API_KEY", "EXA_AI_API_KEY"/);
  assert.match(
    integrationStatusEdge,
    /"FAL_KEY", "FAL_AI_API_KEY", "FAL_API_KEY"/
  );

  assert.match(
    connectorDisconnectRoute,
    /SUPABASE_SERVICE_ROLE_KEY/,
    "Revoking a connector must use the server-only service key."
  );
  assert.doesNotMatch(
    connectorDisconnectRoute,
    /SUPABASE_ANON_KEY|NEXT_PUBLIC_SUPABASE_ANON_KEY/,
    "An anon key must never be used for service-role credential deletion."
  );

  for (const provider of [
    "github",
    "canva",
    "figma",
    "google-drive",
    "google-cloud",
    "supabase",
    "notion",
    "slack",
    "shopify",
    "gitlab",
    "atlassian",
    "discord",
  ]) {
    const callbackProvider = provider === "google-drive" ? "google" : provider;
    assert.match(oauthStartRoute, new RegExp(`"${provider}"`));
    assert.match(integrationConnect, new RegExp(`case "${provider}"`));
    assert.match(integrationCallback, new RegExp(`case "${callbackProvider}"`));
  }

  assert.match(vercelStartRoute, /vercel-connect/);
  assert.match(vercelConnect, /https:\/\/vercel\.com\/oauth\/authorize/);
  assert.match(
    vercelCallback,
    /https:\/\/api\.vercel\.com\/login\/oauth\/token/
  );
  assert.match(vercelCallback, /api\.vercel\.com\/login\/oauth\/userinfo/);

  const canva = getConnectorDefinition("canva");
  assert(canva);
  assert.equal(canva.availability, "configured");
  assert.equal(canva.runtime, "idealy-server");
  assert(canva.secretEnvNames.includes("CANVA_CLIENT_SECRET"));
  assert(canva.operations.some((operation) => operation.id === "list-designs"));
  assert(
    canva.operations
      .filter((operation) => operation.risk !== "read")
      .every((operation) => operation.requiresConfirmation)
  );

  const publicCanva = toPublicConnectorDefinition(canva);
  assert(!("secretEnvNames" in publicCanva));
  assert.equal(publicCanva.requiresServerConfiguration, true);

  const googleDrive = getConnectorDefinition("google-drive");
  assert(googleDrive);
  assert.equal(googleDrive.availability, "configured");

  const supabaseConnector = getConnectorDefinition("supabase");
  assert(supabaseConnector);
  assert.equal(supabaseConnector.auth, "oauth2");
  assert.equal(supabaseConnector.runtime, "supabase-edge");
  assert.deepEqual(supabaseConnector.secretEnvNames, []);

  const pexels = getConnectorDefinition("pexels");
  assert(pexels);
  assert.equal(pexels.auth, "api-key");
  assert(pexels.secretEnvNames.includes("PEXELS_API_KEY"));
  assert(
    pexels.operations.some(
      (operation) => operation.id === "search-stock-photos"
    )
  );
  const publicPexels = toPublicConnectorDefinition(pexels);
  assert(!("secretEnvNames" in publicPexels));
  assert.equal(publicPexels.requiresServerConfiguration, true);

  for (const id of ["exa", "fal", "pexels"]) {
    assert.equal(
      getConnectorDefinition(id)?.availability,
      "configured",
      `${id} must be present as an implemented server connector.`
    );
    assert(
      CHAT_EXECUTABLE_CONNECTOR_IDS.has(id),
      `${id} must be selectable from the Sidealy chat composer.`
    );
  }

  for (const id of ["exa", "fal", "pexels"]) {
    assert.equal(getConnectorDefinition(id)?.runtime, "supabase-edge");
  }

  const supabase = getConnectorDefinition("supabase");
  assert(supabase);
  assert.equal(supabase.availability, "configured");
  assert.equal(supabase.runtime, "supabase-edge");
  assert.equal(supabase.secretEnvNames.length, 0);
  assert.equal(
    toPublicConnectorDefinition(supabase).requiresServerConfiguration,
    false
  );

  const postgres = getConnectorDefinition("postgres");
  assert(postgres);
  assert.equal(postgres.availability, "planned");

  const designConnectors = filterConnectorCatalog({ category: "design" });
  assert(designConnectors.some((connector) => connector.id === "canva"));
  assert(designConnectors.some((connector) => connector.id === "figma"));

  const publishConnectors = filterConnectorCatalog({
    capability: "deployment-production",
  });
  assert(publishConnectors.some((connector) => connector.id === "vercel"));

  console.log(
    `Connector registry checks passed: ${definitions.length} definitions.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
