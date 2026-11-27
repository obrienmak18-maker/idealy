import { smoothStream } from "ai";
import { streamTextDeltaWithFailover } from "@/lib/ai/failover";
import { updateDocumentPrompt } from "@/lib/ai/prompts";
import { createDocumentHandler } from "@/lib/artifacts/server";

export const textDocumentHandler = createDocumentHandler<"text">({
  kind: "text",
  onCreateDocument: async ({ title, prompt: userPrompt, dataStream, modelId }) => {
    let draftContent = "";
    const generationPrompt = userPrompt && userPrompt.trim().length > 0
      ? `${title}\n\nSpecifications:\n${userPrompt}`
      : title;

    await streamTextDeltaWithFailover({
      experimentalTransform: smoothStream({ chunking: "word" }),
      instructions:
        "Write about the given topic. Markdown is supported. Use headings wherever appropriate.",
      onDelta: (textDelta) => {
        draftContent += textDelta;
        dataStream.write({
          data: textDelta,
          transient: true,
          type: "data-textDelta",
        });
      },
      primaryModelId: modelId,
      prompt: generationPrompt,
    });

    return draftContent;
  },
  onUpdateDocument: async ({ document, description, dataStream, modelId }) => {
    let draftContent = "";

    await streamTextDeltaWithFailover({
      experimentalTransform: smoothStream({ chunking: "word" }),
      instructions: updateDocumentPrompt(document.content, "text"),
      onDelta: (textDelta) => {
        draftContent += textDelta;
        dataStream.write({
          data: textDelta,
          transient: true,
          type: "data-textDelta",
        });
      },
      primaryModelId: modelId,
      prompt: description,
    });

    return draftContent;
  },
});
