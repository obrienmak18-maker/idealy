import type {
  LanguageModelV2FinishReason,
  LanguageModelV2,
  LanguageModelV2CallOptions,
  LanguageModelV2Content,
  LanguageModelV2StreamPart,
  LanguageModelV2Usage,
} from "@ai-sdk/provider";

const INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const HYDROGEN_MODEL = "gemini-4-hydrogen";
const EMPTY_USAGE: LanguageModelV2Usage = {
  inputTokens: undefined,
  outputTokens: undefined,
  totalTokens: undefined,
};

type JsonRecord = Record<string, unknown>;
type InteractionsEvent = {
  delta?: JsonRecord;
  event_type?: string;
  error?: { code?: string; message?: string };
  interaction?: {
    created?: string;
    id?: string;
    model?: string;
    status?: string;
    usage?: JsonRecord;
  };
  index?: number;
  step?: JsonRecord;
};

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textContent(text: string) {
  return { type: "text", text };
}

function asBase64(data: string | Uint8Array): string {
  if (typeof data === "string") {
    const dataUrl = data.match(/^data:[^;,]+;base64,(.*)$/s);
    return dataUrl?.[1] ?? data;
  }
  return Buffer.from(data).toString("base64");
}

function fileContent(part: { data: string | Uint8Array | URL; mediaType: string }) {
  const mediaType = part.mediaType || "application/octet-stream";
  if (part.data instanceof URL) {
    return {
      type: mediaType.startsWith("image/") ? "image" : "document",
      uri: part.data.toString(),
      mime_type: mediaType,
    };
  }

  if (typeof part.data === "string" && /^https?:\/\//i.test(part.data)) {
    return {
      type: mediaType.startsWith("image/") ? "image" : "document",
      uri: part.data,
      mime_type: mediaType,
    };
  }

  return {
    type: mediaType.startsWith("image/") ? "image" : "document",
    data: asBase64(part.data),
    mime_type: mediaType,
  };
}

function toolResultContent(output: unknown): unknown[] {
  if (!isRecord(output)) return [textContent(String(output ?? ""))];
  if (output.type === "content" && Array.isArray(output.value)) {
    return output.value.flatMap<unknown>((part): unknown[] => {
      if (!isRecord(part)) return [];
      if (part.type === "text" && typeof part.text === "string") {
        return [textContent(part.text)];
      }
      if (part.type === "media" && typeof part.data === "string" && typeof part.mediaType === "string") {
        return [{
          type: part.mediaType.startsWith("image/") ? "image" : "document",
          data: part.data,
          mime_type: part.mediaType,
        }];
      }
      return [];
    });
  }
  if ("value" in output) {
    const value = output.value;
    return [textContent(typeof value === "string" ? value : JSON.stringify(value))];
  }
  return [textContent(JSON.stringify(output))];
}

export function buildGoogleInteractionRequest(
  modelId: string,
  options: LanguageModelV2CallOptions,
) {
  const systemInstructions: string[] = [];
  const input: JsonRecord[] = [];

  const addModelOutput = (content: unknown[]) => {
    if (content.length > 0) input.push({ type: "model_output", content });
  };

  for (const message of options.prompt) {
    if (message.role === "system") {
      if (message.content.trim()) systemInstructions.push(message.content.trim());
      continue;
    }

    if (message.role === "user") {
      const content = message.content.flatMap<unknown>((part): unknown[] => {
        if (part.type === "text") return [textContent(part.text)];
        if (part.type === "file") return [fileContent(part)];
        return [];
      });
      if (content.length > 0) input.push({ type: "user_input", content });
      continue;
    }

    if (message.role === "assistant") {
      const output: unknown[] = [];
      for (const part of message.content) {
        if (part.type === "text") {
          output.push(textContent(part.text));
        } else if (part.type === "file") {
          output.push(fileContent(part));
        } else if (part.type === "tool-call") {
          addModelOutput(output.splice(0));
          let argumentsValue: unknown = part.input;
          if (typeof argumentsValue === "string") {
            try {
              argumentsValue = JSON.parse(argumentsValue);
            } catch {
              argumentsValue = {};
            }
          }
          input.push({
            type: "function_call",
            id: part.toolCallId,
            name: part.toolName,
            arguments: argumentsValue,
          });
        }
      }
      addModelOutput(output);
      continue;
    }

    for (const part of message.content) {
      input.push({
        type: "function_result",
        call_id: part.toolCallId,
        name: part.toolName,
        result: toolResultContent(part.output),
        is_error: part.output.type === "error-json" || part.output.type === "error-text",
      });
    }
  }

  const tools = (options.tools ?? []).flatMap((tool) =>
    tool.type === "function"
      ? [{
          type: "function",
          name: tool.name,
          ...(tool.description ? { description: tool.description } : {}),
          parameters: tool.inputSchema,
        }]
      : [],
  );

  const selectedToolName = options.toolChoice?.type === "tool" ? options.toolChoice.toolName : null;
  const selectedTool = selectedToolName ? tools.find((tool) => tool.name === selectedToolName) : null;
  if (selectedToolName && !selectedTool) {
    throw new Error(`Gemini tool choice references an unavailable tool: ${selectedToolName}`);
  }
  const interactionTools = selectedTool ? [selectedTool] : tools;

  const generationConfig: JsonRecord = {};
  if (options.maxOutputTokens) generationConfig.max_output_tokens = options.maxOutputTokens;
  if (options.temperature !== undefined) generationConfig.temperature = options.temperature;
  if (options.topP !== undefined) generationConfig.top_p = options.topP;
  if (options.stopSequences?.length) generationConfig.stop_sequences = options.stopSequences;
  if (options.seed !== undefined) generationConfig.seed = options.seed;
  if (options.responseFormat?.type === "json") {
    generationConfig.response_format = options.responseFormat.schema
      ? { type: "json_schema", json_schema: options.responseFormat.schema }
      : { type: "json" };
  }

  return {
    model: modelId,
    input,
    ...(systemInstructions.length > 0 ? { system_instruction: systemInstructions.join("\n\n") } : {}),
    ...(interactionTools.length > 0 ? { tools: interactionTools } : {}),
    ...(selectedTool ? { tool_choice: "any" } : {}),
    ...(options.toolChoice?.type === "none" ? { tool_choice: "none" } : {}),
    ...(options.toolChoice?.type === "required" ? { tool_choice: "any" } : {}),
    ...(Object.keys(generationConfig).length > 0 ? { generation_config: generationConfig } : {}),
    stream: true,
    // The complete conversation history is sent on every call; avoid storing a duplicate transcript.
    store: false,
  };
}

function parseUsage(value: unknown): LanguageModelV2Usage {
  if (!isRecord(value)) return EMPTY_USAGE;
  const numberOrUndefined = (candidate: unknown) =>
    typeof candidate === "number" && Number.isFinite(candidate) ? candidate : undefined;
  return {
    inputTokens: numberOrUndefined(value.total_input_tokens),
    outputTokens: numberOrUndefined(value.total_output_tokens),
    totalTokens: numberOrUndefined(value.total_tokens),
    reasoningTokens: numberOrUndefined(value.total_thought_tokens),
    cachedInputTokens: numberOrUndefined(value.total_cached_tokens),
  };
}

async function* readInteractionEvents(body: ReadableStream<Uint8Array>, signal?: AbortSignal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";

  const parseFrame = (frame: string): InteractionsEvent | null => {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n")
      .trim();
    if (!data || data === "[DONE]") return null;
    try {
      const parsed: unknown = JSON.parse(data);
      return isRecord(parsed) ? parsed as InteractionsEvent : null;
    } catch {
      return null;
    }
  };

  try {
    while (!signal?.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const frames = pending.split(/\r?\n\r?\n/);
      pending = frames.pop() ?? "";
      for (const frame of frames) {
        const event = parseFrame(frame);
        if (event) yield event;
      }
    }
    pending += decoder.decode();
    if (pending.trim()) {
      const event = parseFrame(pending);
      if (event) yield event;
    }
  } finally {
    reader.releaseLock();
  }
}

function responseErrorMessage(body: string, status: number) {
  try {
    const parsed: unknown = JSON.parse(body);
    if (isRecord(parsed) && isRecord(parsed.error) && typeof parsed.error.message === "string") {
      return `Gemini Interactions API (${status}): ${parsed.error.message}`;
    }
  } catch {
    // Use a short plain-text provider message below.
  }
  return `Gemini Interactions API returned HTTP ${status}${body ? `: ${body.slice(0, 400)}` : ""}.`;
}

export function createGoogleInteractionsModel(input: {
  apiKey: string;
  fetch?: typeof fetch;
  modelId?: string;
}): LanguageModelV2 {
  const fetcher = input.fetch ?? fetch;
  const modelId = input.modelId ?? HYDROGEN_MODEL;

  return {
    specificationVersion: "v2",
    provider: "google.interactions",
    modelId,
    supportedUrls: {},

    async doStream(options) {
      const requestBody = buildGoogleInteractionRequest(modelId, options);
      const response = await fetcher(INTERACTIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": input.apiKey,
        },
        body: JSON.stringify(requestBody),
        signal: options.abortSignal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(responseErrorMessage(body, response.status));
      }
      if (!response.body) throw new Error("Gemini Interactions returned no response stream.");

      const stream = new ReadableStream<LanguageModelV2StreamPart>({
        start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] });
          let textId = "gemini-output-0";
          let textOpen = false;
          let reasoningOpen = false;
          let toolCall: { id: string; name: string; input: string } | null = null;
          let toolCallsCount = 0;
          let usage = EMPTY_USAGE;
          let finishReason: LanguageModelV2FinishReason = "unknown";
          let responseMetadataSent = false;

          const closeText = () => {
            if (!textOpen) return;
            controller.enqueue({ type: "text-end", id: textId });
            textOpen = false;
          };
          const closeReasoning = () => {
            if (!reasoningOpen) return;
            controller.enqueue({ type: "reasoning-end", id: "gemini-reasoning" });
            reasoningOpen = false;
          };
          const finishToolCall = () => {
            if (!toolCall) return;
            controller.enqueue({ type: "tool-input-end", id: toolCall.id });
            controller.enqueue({
              type: "tool-call",
              toolCallId: toolCall.id,
              toolName: toolCall.name,
              input: toolCall.input || "{}",
            });
            toolCallsCount += 1;
            toolCall = null;
          };

          void (async () => {
            try {
              for await (const event of readInteractionEvents(response.body!, options.abortSignal)) {
                if (event.event_type === "interaction.created" && event.interaction) {
                  controller.enqueue({
                    type: "response-metadata",
                    ...(event.interaction.id ? { id: event.interaction.id } : {}),
                    ...(event.interaction.created ? { timestamp: new Date(event.interaction.created) } : {}),
                  });
                  responseMetadataSent = true;
                  continue;
                }

                if (event.event_type === "error") {
                  throw new Error(event.error?.message ?? "Gemini returned a stream error.");
                }

                const delta = event.delta;
                if (event.event_type === "step.start" && event.step) {
                  const stepType = asText(event.step.type);
                  if (stepType === "model_output") {
                    closeText();
                    textId = `gemini-output-${event.index ?? 0}`;
                    controller.enqueue({ type: "text-start", id: textId });
                    textOpen = true;
                  } else if (stepType === "thought") {
                    closeReasoning();
                    controller.enqueue({ type: "reasoning-start", id: "gemini-reasoning" });
                    reasoningOpen = true;
                  } else if (stepType === "function_call") {
                    closeText();
                    finishToolCall();
                    const id = asText(event.step.id) || `gemini-tool-${event.index ?? toolCallsCount}`;
                    const name = asText(event.step.name);
                    if (!name) continue;
                    const initialArguments = event.step.arguments;
                    toolCall = {
                      id,
                      name,
                      input: isRecord(initialArguments) && Object.keys(initialArguments).length > 0
                        ? JSON.stringify(initialArguments)
                        : "",
                    };
                    controller.enqueue({
                      type: "tool-input-start",
                      id,
                      toolName: name,
                    });
                    if (toolCall.input) {
                      controller.enqueue({ type: "tool-input-delta", id, delta: toolCall.input });
                    }
                  }
                  continue;
                }

                if (event.event_type === "step.delta" && delta) {
                  if (delta.type === "text" && typeof delta.text === "string") {
                    if (!textOpen) {
                      textId = `gemini-output-${event.index ?? 0}`;
                      controller.enqueue({ type: "text-start", id: textId });
                      textOpen = true;
                    }
                    controller.enqueue({ type: "text-delta", id: textId, delta: delta.text });
                  } else if (delta.type === "thought_summary" && isRecord(delta.content)) {
                    const summaryText = asText(delta.content.text);
                    if (delta.content.type === "text" && summaryText) {
                      if (!reasoningOpen) {
                        controller.enqueue({ type: "reasoning-start", id: "gemini-reasoning" });
                        reasoningOpen = true;
                      }
                      controller.enqueue({ type: "reasoning-delta", id: "gemini-reasoning", delta: summaryText });
                    }
                  } else if (delta.type === "arguments_delta" && typeof delta.arguments === "string" && toolCall) {
                    toolCall.input += delta.arguments;
                    controller.enqueue({ type: "tool-input-delta", id: toolCall.id, delta: delta.arguments });
                  } else if (delta.type === "image" && typeof delta.data === "string") {
                    closeText();
                    controller.enqueue({
                      type: "file",
                      mediaType: asText(delta.mime_type) || "image/png",
                      data: delta.data,
                    });
                  }
                  continue;
                }

                if (event.event_type === "step.stop") {
                  closeText();
                  closeReasoning();
                  finishToolCall();
                  continue;
                }

                if (event.event_type === "interaction.completed" && event.interaction) {
                  usage = parseUsage(event.interaction.usage);
                  finishReason = event.interaction.status === "incomplete"
                    ? "length"
                    : event.interaction.status === "requires_action" || toolCallsCount > 0
                      ? "tool-calls"
                      : "stop";
                }
              }

              closeText();
              closeReasoning();
              finishToolCall();
              if (!responseMetadataSent) {
                controller.enqueue({ type: "response-metadata", modelId });
              }
              controller.enqueue({ type: "finish", usage, finishReason });
              controller.close();
            } catch (error) {
              controller.error(error);
            }
          })();
        },
      });

      return {
        stream,
        request: { body: requestBody },
        response: { headers: Object.fromEntries(response.headers.entries()) },
      };
    },

    async doGenerate(options) {
      const streamed = await this.doStream(options);
      const reader = streamed.stream.getReader();
      const content: LanguageModelV2Content[] = [];
      let text = "";
      let finishReason: LanguageModelV2FinishReason = "unknown";
      let usage = EMPTY_USAGE;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value.type === "text-delta") text += value.delta;
          else if (value.type === "tool-call") content.push(value);
          else if (value.type === "finish") {
            finishReason = value.finishReason;
            usage = value.usage;
          }
        }
      } finally {
        reader.releaseLock();
      }

      if (text) content.unshift({ type: "text", text });
      return {
        content,
        finishReason,
        usage,
        warnings: [],
        request: streamed.request,
        response: streamed.response,
      };
    },
  };
}
