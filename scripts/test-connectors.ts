import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  filterConnectorCatalog,
  getConnectorDefinition,
  listConnectorDefinitions,
  toPublicConnectorDefinition,
} from "../lib/idealy/connectors";
import { DEFAULT_CONNECTORS_CATALOG } from "../sidealy/src/components/connectors/default-connectors";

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
    oauthStartRoute,
    vercelStartRoute,
    integrationConnect,
    integrationCallback,
    vercelConnect,
    vercelCallback,
  ] = await Promise.all([
    readFile("app/(chat)/api/idealy/connectors/route.ts", "utf8"),
    readFile("app/api/idealy/images/route.ts", "utf8"),
    readFile("app/api/idealy/connectors/status/route.ts", "utf8"),
    readFile("app/api/idealy/connectors/start/route.ts", "utf8"),
    readFile("app/api/idealy/connectors/vercel/start/route.ts", "utf8"),
    readFile("supabase/functions/integration-connect/index.ts", "utf8"),
    readFile("supabase/functions/integration-callback/index.ts", "utf8"),
    readFile("supabase/functions/vercel-connect/index.ts", "utf8"),
    readFile("supabase/functions/vercel-callback/index.ts", "utf8"),
  ]);

  assert.match(
    catalogRoute,
    /connectors\.map\(\s*toPublicConnectorDefinition\s*\)/s
  );
  assert.match(catalogRoute, /Cache-Control.*no-store/);
  assert.match(imageRoute, /getSafeToken\(request\)/);
  assert.match(imageRoute, /checkIpRateLimit/);
  assert.match(connectorStatusRoute, /"pexels"/);
  assert.match(connectorStatusRoute, /hasEnvironmentValue\("PEXELS_API_KEY"\)/);
  assert.match(connectorStatusRoute, /const supabaseUserId =/);
  assert.match(
    connectorStatusRoute,
    /const admin = supabaseUserId \? getSupabaseAdmin\(\) : null;/
  );
  assert.match(
    connectorStatusRoute,
    /if \(accessToken && anonKey && !admin\)/,
    "Use the Edge Function when the session has no Supabase user ID."
  );
  const oauthStorageReadiness = connectorStatusRoute.match(
    /const storageReady = Boolean\(([\s\S]*?)\);/
  )?.[1];
  assert(oauthStorageReadiness, "OAuth status must check server storage readiness.");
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

  for (const provider of [
    "github",
    "canva",
    "figma",
    "google-drive",
    "notion",
    "slack",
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
  assert.equal(canva.availability, "planned");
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

  const supabase = getConnectorDefinition("supabase");
  assert(supabase);
  assert.equal(supabase.availability, "configured");
  assert.equal(supabase.runtime, "supabase-edge");
  assert.equal(supabase.secretEnvNames.length, 0);
  assert.equal(
    toPublicConnectorDefinition(supabase).requiresServerConfiguration,
    false
  );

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
