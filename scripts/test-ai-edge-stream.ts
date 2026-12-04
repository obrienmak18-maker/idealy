import assert from "node:assert/strict";
import {
  type IdealyEdgeStreamEvent,
  readIdealyEdgeStream,
} from "../lib/ai/idealy-edge-stream";

const encoder = new TextEncoder();

async function collect(response: Response) {
  const events: IdealyEdgeStreamEvent[] = [];
  for await (const event of readIdealyEdgeStream(response)) {
    events.push(event);
  }
  return events;
}

const sse = (chunks: Uint8Array[]) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(chunk);
        }
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream; charset=utf-8" } }
  );

async function main() {
  const unicodeFrame = encoder.encode(
    'data: {"choices":[{"delta":{"content":"Réponse vérifiée."}}]}\n\n'
  );
  const splitAt = unicodeFrame.indexOf(0xc3);
  assert.ok(
    splitAt > 0,
    "The SSE contract fixture must contain split UTF-8 text."
  );
  assert.deepEqual(
    await collect(
      sse([unicodeFrame.slice(0, splitAt + 1), unicodeFrame.slice(splitAt + 1)])
    ),
    [{ kind: "text", text: "Réponse vérifiée." }]
  );

  assert.deepEqual(
    await collect(
      Response.json({ choices: [{ message: { content: "JSON response." } }] })
    ),
    [{ kind: "text", text: "JSON response." }]
  );

  assert.deepEqual(
    await collect(
      sse([
        encoder.encode(
          'data: {"type":"idealy_tool_activity","activity":{"toolCallId":"tool-1","toolName":"search"}}\n\n'
        ),
        encoder.encode(
          'data: {"type":"idealy_file_event","event":{"eventType":"file_saved","path":"src/app.tsx"}}\n\n'
        ),
      ])
    ),
    [
      {
        activity: { toolCallId: "tool-1", toolName: "search" },
        kind: "tool-activity",
      },
      {
        event: { eventType: "file_saved", path: "src/app.tsx" },
        kind: "file-event",
      },
    ]
  );

  await assert.rejects(
    collect(sse([encoder.encode("data: [DONE]\n\n")])),
    /completed without assistant content/
  );

  await assert.rejects(
    collect(Response.json({ error: { message: "Provider unavailable." } })),
    /Provider unavailable/
  );

  console.log("Idealy Edge AI stream contract passed.");
}

void main();
