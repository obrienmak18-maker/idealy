import { chatModels, DEFAULT_CHAT_MODEL } from "@/lib/ai/models";

export async function GET() {
  const headers = {
    "Cache-Control": "private, no-cache, max-age=0",
  };

  const models = chatModels.map(({ capabilities, id, name, provider }) => ({
    capabilities: capabilities ?? {
      reasoning: false,
      tools: false,
      vision: false,
    },
    id,
    name,
    provider,
  }));

  return Response.json(
    {
      capabilities: Object.fromEntries(
        models.map(({ capabilities, id }) => [id, capabilities]),
      ),
      defaultModel: DEFAULT_CHAT_MODEL,
      models,
    },
    { headers },
  );
}
