import {
  listConnectorDefinitions,
  toPublicConnectorDefinition,
} from "@/lib/idealy/connectors";

/** Return display metadata only; provider secrets and connection state stay server-side. */
export async function GET() {
  const connectors = listConnectorDefinitions().map(
    toPublicConnectorDefinition
  );

  return Response.json(
    { connectors, version: 1 },
    { headers: { "Cache-Control": "no-store" } }
  );
}
