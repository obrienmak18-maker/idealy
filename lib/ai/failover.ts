import {
  type InferUIMessageChunk,
  streamText,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { isTestEnvironment } from "@/lib/constants";
import { DEFAULT_FALLBACK_MODEL_IDS } from "./models";
import { getLanguageModel, isDirectProviderConfigured } from "./providers";

const RETRYABLE_ERROR_PATTERNS = [
  /\b(400|401|402|404|429|500|502|503|504)\b/i,
  /insufficient[_\s-]*(credit|credits|balance|funds|quota)/i,
  /credit balance too low/i,
  /no credits remaining/i,
  /invalid api key/i,
  /tool_use_failed|failed to parse tool call arguments|invalid tool/i,
  /quota|rate[\s_-]*limit|high demand|service[_\s-]*unavailable|overloaded|temporarily unavailable|no longer available/i,
  /econnreset|econnrefused|etimedout|ehostunreach|enetunreach|und_err_connect|socket hang up|connection (?:reset|closed)|timeout|stalled|fetch failed/i,
];

const FIRST_OUTPUT_TIMEOUT_MS = 25_000;

async function readWithTimeout<T>(
  reader: ReadableStreamDefaultReader<T>,
  timeoutMs: number
): Promise<ReadableStreamReadResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `Model stream stalled without output after ${timeoutMs}ms (timeout)`
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

const SUBSTANTIVE_UI_CHUNKS = new Set([
  "text-delta",
  "reasoning-delta",
  "tool-input-start",
  "tool-input-delta",
  "tool-input-available",
  "tool-output-available",
  "tool-output-error",
  "source-url",
  "source-document",
  "file",
]);

function getErrorChain(error: unknown): unknown[] {
  const chain: unknown[] = [];
  const visited = new Set<object>();
  let current = error;

  while (current !== null && current !== undefined && chain.length < 6) {
    if (typeof current !== "object") {
      chain.push(current);
      break;
    }
    if (visited.has(current)) {
      break;
    }

    visited.add(current);
    chain.push(current);
    current = (current as { cause?: unknown }).cause;
  }

  return chain;
}

function extractErrorMessage(error: unknown): string {
  const details = getErrorChain(error).flatMap((entry) => {
    if (entry instanceof Error) {
      return [entry.message];
    }
    if (typeof entry === "string") {
      return [entry];
    }
    if (typeof entry === "object" && entry !== null) {
      const record = entry as { code?: unknown; message?: unknown };
      return [record.message, record.code].filter(
        (value): value is string => typeof value === "string"
      );
    }
    return [];
  });

  return details.join(" ") || String(error);
}

function getHttpStatusCode(error: unknown): number | undefined {
  for (const entry of getErrorChain(error)) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const record = entry as { statusCode?: unknown; status?: unknown };
    if (typeof record.statusCode === "number") {
      return record.statusCode;
    }
    if (typeof record.status === "number") {
      return record.status;
    }
  }
}

/**
 * Returns true when a provider error happens from account credits, quota limits,
 * invalid credentials, or transient availability spikes and another provider may succeed.
 */
export function isRetryableModelError(error: unknown): boolean {
  const status = getHttpStatusCode(error);
  if (
    status === 400 ||
    status === 401 ||
    status === 402 ||
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }
  const message = extractErrorMessage(error);
  return RETRYABLE_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

/**
 * Deduplicated candidate model list starting with `primaryModelId`, followed by
 * configured direct fallback models. In test mode only the primary model is used.
 */
export function getFailoverModelIds(primaryModelId: string): string[] {
  if (isTestEnvironment) {
    return [primaryModelId];
  }

  const ordered = [primaryModelId, ...DEFAULT_FALLBACK_MODEL_IDS];
  const seen = new Set<string>();
  const candidates: string[] = [];

  for (const id of ordered) {
    if (!id || seen.has(id)) {
      continue;
    }
    if (isDirectProviderConfigured(id)) {
      seen.add(id);
      candidates.push(id);
    }
  }

  return candidates.length > 0 ? candidates : [primaryModelId];
}

/**
 * Streams UI message chunks while failing over to alternative configured providers
 * if an upstream model errors before emitting substantive output.
 */
export function createFailoverUIStream<
  UI_MESSAGE extends UIMessage = UIMessage,
>({
  primaryModelId,
  sendReasoning,
  runAttempt,
  onModelSelected,
}: {
  primaryModelId: string;
  sendReasoning: boolean;
  runAttempt: (activeModelId: string) => {
    stream: Parameters<typeof toUIMessageStream>[0]["stream"];
  };
  onModelSelected?: (activeModelId: string, attemptIndex: number) => void;
}): ReadableStream<InferUIMessageChunk<UI_MESSAGE>> {
  const candidateIds = getFailoverModelIds(primaryModelId);

  return new ReadableStream<UIMessageChunk>({
    async start(controller) {
      let lastError: unknown = null;

      for (let index = 0; index < candidateIds.length; index += 1) {
        const activeModelId = candidateIds[index];
        onModelSelected?.(activeModelId, index);

        let reader: ReadableStreamDefaultReader<UIMessageChunk> | null = null;
        let hasEmittedSubstantiveChunk = false;
        const bufferedPreamble: UIMessageChunk[] = [];
        let shouldRetryNextCandidate = false;
        let capturedRawStreamError: unknown = null;

        try {
          const result = runAttempt(activeModelId);
          type StreamPart =
            Parameters<
              typeof toUIMessageStream
            >[0]["stream"] extends ReadableStream<infer P>
              ? P
              : unknown;
          const tappedStream = result.stream.pipeThrough(
            new TransformStream<StreamPart, StreamPart>({
              transform(part, transformController) {
                if (
                  part &&
                  typeof part === "object" &&
                  "type" in part &&
                  part.type === "error" &&
                  "error" in part
                ) {
                  capturedRawStreamError = (part as { error?: unknown }).error;
                }
                transformController.enqueue(part);
              },
            })
          );
          const uiStream = toUIMessageStream({
            sendReasoning,
            stream: tappedStream,
          });
          reader = uiStream.getReader();

          while (true) {
            const { done, value } = hasEmittedSubstantiveChunk
              ? await reader.read()
              : await readWithTimeout(reader, FIRST_OUTPUT_TIMEOUT_MS);
            if (done) {
              for (const chunk of bufferedPreamble) {
                controller.enqueue(chunk);
              }
              bufferedPreamble.length = 0;
              controller.close();
              return;
            }

            if (value.type === "error") {
              const rawError =
                capturedRawStreamError ??
                value.errorText ??
                "Model stream error";
              const shouldRetryPreOutput =
                !hasEmittedSubstantiveChunk &&
                index < candidateIds.length - 1 &&
                (isRetryableModelError(rawError) ||
                  value.errorText === "An error occurred.");

              if (shouldRetryPreOutput) {
                lastError =
                  rawError instanceof Error
                    ? rawError
                    : new Error(extractErrorMessage(rawError));
                shouldRetryNextCandidate = true;
                break;
              }
              for (const chunk of bufferedPreamble) {
                controller.enqueue(chunk);
              }
              bufferedPreamble.length = 0;
              controller.enqueue(value);
              continue;
            }

            const isSubstantive =
              SUBSTANTIVE_UI_CHUNKS.has(value.type) ||
              value.type.startsWith("data-");

            if (!hasEmittedSubstantiveChunk && !isSubstantive) {
              bufferedPreamble.push(value);
              continue;
            }

            if (!hasEmittedSubstantiveChunk) {
              hasEmittedSubstantiveChunk = true;
              for (const chunk of bufferedPreamble) {
                controller.enqueue(chunk);
              }
              bufferedPreamble.length = 0;
            }

            controller.enqueue(value);
          }
        } catch (error) {
          lastError = error;
          if (
            !hasEmittedSubstantiveChunk &&
            index < candidateIds.length - 1 &&
            isRetryableModelError(error)
          ) {
            shouldRetryNextCandidate = true;
          } else {
            controller.error(error);
            return;
          }
        } finally {
          if (shouldRetryNextCandidate && reader) {
            await reader.cancel().catch(() => undefined);
          }
        }

        if (!shouldRetryNextCandidate) {
          return;
        }

        console.warn(
          `[Idealy Failover] Model "${activeModelId}" failed before output (${extractErrorMessage(lastError)}); switching to "${candidateIds[index + 1]}".`
        );
      }

      controller.error(
        lastError instanceof Error
          ? lastError
          : new Error(
              extractErrorMessage(
                lastError ?? "All configured AI providers failed."
              )
            )
      );
    },
  }) as unknown as ReadableStream<InferUIMessageChunk<UI_MESSAGE>>;
}

/**
 * Generates plain text deltas (e.g. for document/code artifacts) with pre-output failover
 * across configured providers when a model fails with quota/billing/availability errors.
 */
export async function streamTextDeltaWithFailover({
  primaryModelId,
  instructions,
  prompt,
  experimentalTransform,
  maxOutputTokens,
  onDelta,
}: {
  primaryModelId: string;
  instructions: string;
  prompt: string;
  experimentalTransform?: Parameters<
    typeof streamText
  >[0]["experimental_transform"];
  maxOutputTokens?: number;
  onDelta: (textDelta: string) => void;
}): Promise<string> {
  const candidateIds = getFailoverModelIds(primaryModelId);
  let lastError: unknown = null;

  for (let index = 0; index < candidateIds.length; index += 1) {
    const activeModelId = candidateIds[index];
    let emittedText = "";

    try {
      const { stream } = streamText({
        ...(experimentalTransform
          ? { experimental_transform: experimentalTransform }
          : {}),
        ...(typeof maxOutputTokens === "number" && maxOutputTokens > 0
          ? { maxOutputTokens }
          : {}),
        instructions,
        model: getLanguageModel(activeModelId),
        prompt,
      });

      for await (const delta of stream) {
        if (delta.type === "error") {
          throw delta.error instanceof Error
            ? delta.error
            : new Error(extractErrorMessage(delta.error));
        }
        if (delta.type === "text-delta") {
          emittedText += delta.text;
          onDelta(delta.text);
        }
      }

      if (emittedText.length > 0) {
        return emittedText;
      }
      throw new Error(
        `Model "${activeModelId}" ended without emitting content.`
      );
    } catch (error) {
      lastError = error;
      if (
        emittedText.length === 0 &&
        index < candidateIds.length - 1 &&
        isRetryableModelError(error)
      ) {
        console.warn(
          `[Idealy Artifact Failover] Model "${activeModelId}" failed (${extractErrorMessage(error)}); switching to "${candidateIds[index + 1]}".`
        );
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(
        "All configured AI providers failed to generate artifact content."
      );
}
