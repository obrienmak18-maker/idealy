import { streamTextDeltaWithFailover } from "@/lib/ai/failover";
import { sheetPrompt, updateDocumentPrompt } from "@/lib/ai/prompts";
import { createDocumentHandler } from "@/lib/artifacts/server";

export const sheetDocumentHandler = createDocumentHandler<"sheet">({
  kind: "sheet",
  onCreateDocument: async ({ title, prompt: userPrompt, dataStream, modelId }) => {
    let draftContent = "";
    const generationPrompt = userPrompt && userPrompt.trim().length > 0
      ? `${title}\n\nData requirements:\n${userPrompt}`
      : title;

    await streamTextDeltaWithFailover({
      instructions: `${sheetPrompt}\n\nOutput ONLY the raw CSV data. No explanations, no markdown fences.`,
      onDelta: (textDelta) => {
        draftContent += textDelta;
        dataStream.write({
          data: draftContent,
          transient: true,
          type: "data-sheetDelta",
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
      instructions: `${updateDocumentPrompt(document.content, "sheet")}\n\nOutput ONLY the raw CSV data. No explanations, no markdown fences.`,
      onDelta: (textDelta) => {
        draftContent += textDelta;
        dataStream.write({
          data: draftContent,
          transient: true,
          type: "data-sheetDelta",
        });
      },
      primaryModelId: modelId,
      prompt: description,
    });

    return draftContent;
  },
});
