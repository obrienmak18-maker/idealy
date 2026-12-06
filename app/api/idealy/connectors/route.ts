import { connectorCatalog, toPublicConnectorDefinition } from "@/lib/idealy/connectors";

const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

/**
 * Public, non-secret connector metadata for the client catalogue.
 * Readiness and user connection state are returned separately by /status.
 */
export async function GET() {
  return Response.json(
    {
      connectors: connectorCatalog.map(toPublicConnectorDefinition),
    },
    { headers }
  );
}
