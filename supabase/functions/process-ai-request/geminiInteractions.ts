const INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

type JsonRecord = Record<string, unknown>;
type GeminiEvent = {
  delta?: JsonRecord;
  event_type?: string;
  error?: { code?: string; message?: string };
  interaction?: {
    created?: string;
    id?: string;
    status?: string;
    steps?: JsonRecord[];
    usage?: JsonRecord;
  };
  index?: number;
  step?: JsonRecord;
};

function record(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function string(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textContent(text: string) {
  return { type: "text", text };
}

function contentParts(value: unknown): JsonRecord[] {
  if (typeof value === "string") return value ? [textContent(value)] : [];
  if (!Array.isArray(value)) return [];
  return value.flatMap((part): JsonRecord[] => {
    if (!record(part)) return [];
    if (part.type === "text" && typeof part.text === "string") return [textContent(part.text)];
    if (part.type === "image_url" && record(part.image_url) && typeof part.image_url.url === "string") {
      const url = part.image_url.url;
      const dataUrl = url.match(/^data:([^;,]+);base64,(.+)$/s);
      return [dataUrl
        ? { type: "image", data: dataUrl[2], mime_type: dataUrl[1] }
        : { type: "image", uri: url, mime_type: "image/jpeg" }];
    }
    return [];
  });
}

function toolArguments(value: unknown): unknown {
  if (typeof value !== "string") return record(value) ? value : {};
  try {
    const parsed: unknown = JSON.parse(value);
    return record(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function buildGeminiInteractionsBody(body: unknown) {
  const request = record(body) ? body : {};
  const messages = Array.isArray(request.messages) ? request.messages : [];
  const systemInstructions: string[] = [];
  const input: JsonRecord[] = [];

  for (const candidate of messages) {
    if (!record(candidate)) continue;
    const role = string(candidate.role);
    if (role === "system" || role === "developer") {
      const text = typeof candidate.content === "string" ? candidate.content.trim() : "";
      if (text) systemInstructions.push(text);
      continue;
    }
    if (role === "user") {
      const content = contentParts(candidate.content);
      if (content.length) input.push({ type: "user_input", content });
      continue;
    }
    if (role === "assistant") {
      const output = contentParts(candidate.content);
      if (output.length) input.push({ type: "model_output", content: output });
      const calls = Array.isArray(candidate.tool_calls) ? candidate.tool_calls : [];
      for (const value of calls) {
        if (!record(value) || !record(value.function)) continue;
        const name = string(value.function.name);
        if (!name) continue;
        input.push({
          type: "function_call",
          id: string(value.id) || crypto.randomUUID(),
          name,
          arguments: toolArguments(value.function.arguments),
        });
      }
      continue;
    }
    if (role === "tool" || role === "function") {
      const callId = string(candidate.tool_call_id) || string(candidate.call_id);
      if (!callId) continue;
      const content = typeof candidate.content === "string"
        ? candidate.content
        : JSON.stringify(candidate.content ?? "");
      input.push({
        type: "function_result",
        call_id: callId,
        ...(string(candidate.name) ? { name: string(candidate.name) } : {}),
        result: [{ type: "text", text: content }],
      });
    }
  }

  const configuredTools = Array.isArray(request.tools) ? request.tools : [];
  const tools = configuredTools.flatMap((candidate): JsonRecord[] => {
    if (!record(candidate)) return [];
    const fn = record(candidate.function) ? candidate.function : candidate;
    const name = string(fn.name);
    if (!name) return [];
    return [{
      type: "function",
      name,
      ...(string(fn.description) ? { description: string(fn.description) } : {}),
      parameters: record(fn.parameters) ? fn.parameters : { type: "object", properties: {} },
    }];
  });

  const maxTokens = Number(request.max_tokens);
  const generationConfig: JsonRecord = {};
  if (Number.isFinite(maxTokens) && maxTokens > 0) {
    generationConfig.max_output_tokens = Math.min(Math.floor(maxTokens), 65_536);
  }
  if (typeof request.temperature === "number") generationConfig.temperature = request.temperature;
  if (typeof request.top_p === "number") generationConfig.top_p = request.top_p;

  const toolChoice = request.tool_choice;
  const selectedToolName = record(toolChoice) && record(toolChoice.function)
    ? string(toolChoice.function.name)
    : "";
  const toolChoiceConfig = selectedToolName
    ? { mode: "any", allowed_tools: [selectedToolName] }
    : toolChoice === "none"
      ? "none"
      : toolChoice === "required"
        ? "any"
        : undefined;

  return {
    model: string(request.model) || "gemini-4-hydrogen",
    ...(input.length ? { input } : { input: "" }),
    ...(systemInstructions.length ? { system_instruction: systemInstructions.join("\n\n") } : {}),
    ...(tools.length ? { tools } : {}),
    ...(toolChoiceConfig ? { tool_choice: toolChoiceConfig } : {}),
    ...(Object.keys(generationConfig).length ? { generation_config: generationConfig } : {}),
    stream: request.stream === true,
    store: false,
  };
}

function interactionOutput(interaction: JsonRecord) {
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  const content: string[] = [];
  const toolCalls: JsonRecord[] = [];
  for (const candidate of steps) {
    if (!record(candidate)) continue;
    if (candidate.type === "model_output" && Array.isArray(candidate.content)) {
      for (const part of candidate.content) {
        if (record(part) && part.type === "text" && typeof part.text === "string") content.push(part.text);
      }
    }
    if (candidate.type === "function_call" && string(candidate.name)) {
      toolCalls.push({
        id: string(candidate.id) || crypto.randomUUID(),
        type: "function",
        function: {
          name: string(candidate.name),
          arguments: JSON.stringify(toolArguments(candidate.arguments)),
        },
      });
    }
  }
  return {
    choices: [{
      message: {
        role: "assistant",
        content: content.join("") || null,
        ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
      },
      finish_reason: toolCalls.length ? "tool_calls" : "stop",
    }],
    ...(record(interaction.usage) ? { usage: interaction.usage } : {}),
  };
}

function encodeSse(controller: ReadableStreamDefaultController<Uint8Array>, encoder: TextEncoder, value: unknown) {
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(value)}\n\n`));
}

function parseEvent(frame: string): GeminiEvent | null {
  const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart()).join("\n").trim();
  if (!data || data === "[DONE]") return null;
  try {
    const parsed: unknown = JSON.parse(data);
    return record(parsed) ? parsed as GeminiEvent : null;
  } catch {
    return null;
  }
}

function adaptGeminiStream(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        let pending = "";
        let toolIndex = 0;
        let finishReason: "stop" | "tool_calls" | "length" = "stop";
        let interactionId = "idealy-gemini-interaction";
        let completed = false;
        const emitDelta = (delta: JsonRecord) => encodeSse(controller, encoder, {
          id: interactionId,
          object: "chat.completion.chunk",
          choices: [{ index: 0, delta, finish_reason: null }],
        });
        const consume = (frame: string) => {
          const event = parseEvent(frame);
          if (!event) return;
          if (event.event_type === "interaction.created") {
            interactionId = string(event.interaction?.id) || interactionId;
          } else if (event.event_type === "step.start" && event.step?.type === "function_call") {
            finishReason = "tool_calls";
            emitDelta({ tool_calls: [{
              index: toolIndex++,
              id: string(event.step.id) || crypto.randomUUID(),
              type: "function",
              function: { name: string(event.step.name), arguments: "" },
            }] });
          } else if (event.event_type === "step.delta" && event.delta?.type === "text") {
            const text = string(event.delta.text);
            if (text) emitDelta({ content: text });
          } else if (event.event_type === "step.delta" && event.delta?.type === "arguments_delta") {
            emitDelta({ tool_calls: [{ index: Math.max(0, toolIndex - 1), function: { arguments: string(event.delta.arguments) } }] });
          } else if (event.event_type === "interaction.completed") {
            completed = true;
            if (event.interaction?.status === "incomplete") finishReason = "length";
            encodeSse(controller, encoder, {
              id: interactionId,
              object: "chat.completion.chunk",
              choices: [{ index: 0, delta: {}, finish_reason: finishReason }],
              ...(record(event.interaction?.usage) ? { usage: event.interaction.usage } : {}),
            });
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
          } else if (event.event_type === "error") {
            throw new Error(event.error?.message || "Gemini returned a stream error.");
          }
        };
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            pending += decoder.decode(value, { stream: true });
            const frames = pending.split(/\r?\n\r?\n/);
            pending = frames.pop() ?? "";
            for (const frame of frames) {
              consume(frame);
              if (completed) return;
            }
          }
          pending += decoder.decode();
          if (pending.trim()) consume(pending);
          if (!completed) {
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
          }
        } catch (error) {
          controller.error(error);
        } finally {
          reader.releaseLock();
        }
      })();
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  return stream;
}

export async function fetchGeminiInteractions(input: {
  apiKey: string;
  body: unknown;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
}): Promise<Response> {
  const fetcher = input.fetcher ?? fetch;
  const requestBody = buildGeminiInteractionsBody(input.body);
  const upstream = await fetcher(INTERACTIONS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": input.apiKey },
    body: JSON.stringify(requestBody),
    signal: input.signal,
  });
  if (!upstream.ok) return upstream;

  if (requestBody.stream) {
    if (!upstream.body) return new Response("Gemini returned no event stream.", { status: 502 });
    return new Response(adaptGeminiStream(upstream.body), {
      status: upstream.status,
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
    });
  }

  const result: unknown = await upstream.json().catch(() => null);
  if (!record(result)) return new Response(JSON.stringify({ error: { message: "Gemini returned an invalid interaction." } }), { status: 502 });
  const interaction = record(result.interaction) ? result.interaction : result;
  return Response.json(interactionOutput(interaction), { status: upstream.status });
}
