export type IdealyEdgeStreamEvent =
  | { kind: "reasoning"; text: string }
  | { kind: "text"; text: string }
  | { kind: "tool-activity"; activity: Record<string, unknown> }
  | { kind: "file-event"; event: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getText(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (!Array.isArray(value)) {
    return "";
  }
  return value
    .map((part) =>
      isRecord(part) && typeof part.text === "string" ? part.text : ""
    )
    .join("");
}

function getErrorMessage(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  if (isRecord(value) && typeof value.message === "string") {
    return value.message;
  }
  return null;
}

function decodePayload(payload: unknown): IdealyEdgeStreamEvent[] {
  if (!isRecord(payload)) {
    throw new Error("The Idealy AI backend returned an invalid response.");
  }

  const errorMessage = getErrorMessage(payload.error);
  if (errorMessage) {
    throw new Error(errorMessage);
  }

  if (
    payload.type === "idealy_tool_activity" &&
    isRecord(payload.activity) &&
    typeof payload.activity.toolCallId === "string"
  ) {
    return [{ activity: payload.activity, kind: "tool-activity" }];
  }

  if (payload.type === "idealy_file_event" && payload.event) {
    return [{ event: payload.event, kind: "file-event" }];
  }

  if (payload.type === "reasoning-delta" && typeof payload.delta === "string") {
    return payload.delta ? [{ kind: "reasoning", text: payload.delta }] : [];
  }

  if (payload.type === "text-delta" && typeof payload.delta === "string") {
    return payload.delta ? [{ kind: "text", text: payload.delta }] : [];
  }

  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  return choices.flatMap((choice) => {
    if (!isRecord(choice)) {
      return [];
    }
    const delta = isRecord(choice.delta) ? choice.delta : null;
    const message = isRecord(choice.message) ? choice.message : null;
    const reasoning = getText(
      delta?.reasoning_content ??
        delta?.reasoning ??
        message?.reasoning_content ??
        message?.reasoning
    );
    const content = getText(delta?.content ?? message?.content);
    const events: IdealyEdgeStreamEvent[] = [];
    if (reasoning) {
      events.push({ kind: "reasoning", text: reasoning });
    }
    if (content) {
      events.push({ kind: "text", text: content });
    }
    return events;
  });
}

function decodeSseFrame(frame: string): IdealyEdgeStreamEvent[] {
  const data = frame
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n")
    .trim();

  if (!data || data === "[DONE]") {
    return [];
  }

  let payload: unknown;
  try {
    payload = JSON.parse(data);
  } catch (error) {
    throw new Error("The Idealy AI backend sent an invalid stream event.", {
      cause: error,
    });
  }
  return decodePayload(payload);
}

function createThinkTagSplitter() {
  let inThink = false;
  let pendingTag = "";

  const flush = (chunk: string): IdealyEdgeStreamEvent[] => {
    let buffer = pendingTag + chunk;
    pendingTag = "";
    const out: IdealyEdgeStreamEvent[] = [];

    while (buffer.length > 0) {
      const targetTag = inThink ? "</think>" : "<think>";
      const matchIndex = buffer.indexOf(targetTag);
      if (matchIndex >= 0) {
        const before = buffer.slice(0, matchIndex);
        if (before) {
          out.push({ kind: inThink ? "reasoning" : "text", text: before });
        }
        inThink = !inThink;
        buffer = buffer.slice(matchIndex + targetTag.length);
        continue;
      }

      const lastOpen = buffer.lastIndexOf("<");
      if (
        lastOpen >= 0 &&
        buffer.length - lastOpen < targetTag.length &&
        targetTag.startsWith(buffer.slice(lastOpen))
      ) {
        const safePrefix = buffer.slice(0, lastOpen);
        if (safePrefix) {
          out.push({ kind: inThink ? "reasoning" : "text", text: safePrefix });
        }
        pendingTag = buffer.slice(lastOpen);
        break;
      }

      out.push({ kind: inThink ? "reasoning" : "text", text: buffer });
      break;
    }

    return out;
  };

  const end = (): IdealyEdgeStreamEvent[] => {
    if (!pendingTag) {
      return [];
    }
    const remaining = pendingTag;
    pendingTag = "";
    return [{ kind: inThink ? "reasoning" : "text", text: remaining }];
  };

  return { end, push: flush };
}

/** Reads the current OpenAI-compatible SSE contract and compatible JSON replies. */
export async function* readIdealyEdgeStream(
  response: Response
): AsyncGenerator<IdealyEdgeStreamEvent> {
  if (!response.body) {
    throw new Error("The Idealy AI backend returned an empty response.");
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  let hasOutput = false;
  const thinkSplitter = createThinkTagSplitter();

  if (contentType.includes("json")) {
    const payload = await response.json().catch(() => null);
    const events = decodePayload(payload);
    for (const rawEvent of events) {
      const splitEvents =
        rawEvent.kind === "text"
          ? thinkSplitter.push(rawEvent.text)
          : [rawEvent];
      for (const event of splitEvents) {
        hasOutput = true;
        yield event;
      }
    }
  } else if (contentType.includes("event-stream")) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        pending += done
          ? decoder.decode()
          : decoder.decode(value, { stream: true });
        const frames = pending.split(/\r?\n\r?\n/);
        pending = frames.pop() ?? "";

        for (const frame of frames) {
          for (const rawEvent of decodeSseFrame(frame)) {
            const splitEvents =
              rawEvent.kind === "text"
                ? thinkSplitter.push(rawEvent.text)
                : [rawEvent];
            for (const event of splitEvents) {
              hasOutput = true;
              yield event;
            }
          }
        }

        if (done) {
          if (pending.trim()) {
            for (const rawEvent of decodeSseFrame(pending)) {
              const splitEvents =
                rawEvent.kind === "text"
                  ? thinkSplitter.push(rawEvent.text)
                  : [rawEvent];
              for (const event of splitEvents) {
                hasOutput = true;
                yield event;
              }
            }
          }
          break;
        }
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  } else {
    const payload = await response.json().catch(() => null);
    const events = decodePayload(payload);
    for (const rawEvent of events) {
      const splitEvents =
        rawEvent.kind === "text"
          ? thinkSplitter.push(rawEvent.text)
          : [rawEvent];
      for (const event of splitEvents) {
        hasOutput = true;
        yield event;
      }
    }
  }

  for (const tailEvent of thinkSplitter.end()) {
    hasOutput = true;
    yield tailEvent;
  }

  if (!hasOutput) {
    throw new Error(
      "The Idealy AI backend completed without assistant content."
    );
  }
}
