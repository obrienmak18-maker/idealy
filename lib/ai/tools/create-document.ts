import { tool, type UIMessageStreamWriter } from "ai";
import type { Session } from "next-auth";
import { z } from "zod";
import {
  artifactKinds,
  documentHandlersByArtifactKind,
  type WorkspaceGeneratedFilePayload,
} from "@/lib/artifacts/server";
import type { ArtifactKind } from "@/components/chat/artifact";
import type { ChatMessage } from "@/lib/types";
import { generateUUID } from "@/lib/utils";

type CreateDocumentProps = {
  session: Session;
  dataStream: UIMessageStreamWriter<ChatMessage>;
  modelId: string;
};

export const createDocument = ({
  session,
  dataStream,
  modelId,
}: CreateDocumentProps) =>
  tool({
    description:
      "Create an artifact or full multi-file web application workspace. For web apps, SaaS, dashboards, websites, or landing pages (kind: 'code'), call createDocument with a concise title and rich prompt specifications; Idealy automatically builds a complete multi-file project (React + Vite + Tailwind + shadcn/ui, Next.js App Router, Vue, Svelte, Astro, or backend stacks) rather than a single HTML file.",
    inputSchema: z.object({
      kind: z
        .enum(artifactKinds)
        .describe(
          "REQUIRED. 'code' for applications, landing pages, websites, dashboards, or scripts; 'text' for documents/essays; 'sheet' for spreadsheets",
        ),
      title: z.string().describe("A concise descriptive title for the artifact"),
      prompt: z
        .string()
        .describe(
          "Detailed specifications, tech stack, visual sections, layout, colors, and interactive features for the application or document",
        ),
      framework: z
        .string()
        .optional()
        .describe(
          "Optional explicit target framework (e.g. 'react-vite-tailwind-shadcn', 'nextjs', 'vue', 'svelte', 'astro', 'fastapi')",
        ),
    }),
    execute: async ({ title, kind, prompt, framework }) => {
      const id = generateUUID();

      const effectiveKind: ArtifactKind =
        kind && (artifactKinds as readonly string[]).includes(kind)
          ? (kind as ArtifactKind)
          : "code";
      const effectiveTitle =
        typeof title === "string" && title.trim().length > 0
          ? title.trim()
          : "Idealy Application";
      const effectivePrompt =
        typeof prompt === "string" && prompt.trim().length > 0
          ? prompt.trim()
          : effectiveTitle;

      // 1. Initialise artifact in UI
      dataStream.write({ data: effectiveKind, transient: true, type: "data-kind" });
      dataStream.write({ data: id, transient: true, type: "data-id" });
      dataStream.write({ data: effectiveTitle, transient: true, type: "data-title" });
      dataStream.write({ data: null, transient: true, type: "data-clear" });

      // 2. Run the document handler (generates + streams full multi-file workspace for apps)
      const documentHandler =
        documentHandlersByArtifactKind.find((dh) => dh.kind === effectiveKind) ??
        documentHandlersByArtifactKind.find((dh) => dh.kind === "code")!;

      let generatedFiles: WorkspaceGeneratedFilePayload[] = [];
      let detectedFramework = framework?.trim() || "react-vite-typescript";

      await documentHandler.onCreateDocument({
        dataStream,
        framework,
        id,
        modelId,
        onFilesGenerated: (files, resolvedFramework) => {
          generatedFiles = files;
          if (resolvedFramework) {
            detectedFramework = resolvedFramework;
          }
        },
        prompt: effectivePrompt,
        session,
        title: effectiveTitle,
      });

      dataStream.write({ data: null, transient: true, type: "data-finish" });

      // 3. Additive Cloud Firestore sync (non-blocking) for all generated files
      if (generatedFiles.length > 0) {
        import("@/lib/firebase/firestore-sync")
          .then(({ syncProjectToFirestoreServer }) =>
            syncProjectToFirestoreServer({
              files: generatedFiles,
              metadata: { framework: detectedFramework, modelId },
              projectId: id,
              title: effectiveTitle,
              userId: session.user?.id,
            }),
          )
          .catch(() => {});
      }

      const fileListSummary = generatedFiles
        .filter((f) => !f.path.startsWith(".idealy/"))
        .map((f) => f.path)
        .slice(0, 12)
        .join(", ");

      return {
        content:
          effectiveKind === "code"
            ? `Multi-file ${detectedFramework} project '${effectiveTitle}' with ${generatedFiles.length} files (${fileListSummary}) was created successfully.`
            : "A document was created and is now visible to the user.",
        files: generatedFiles.map((f) => f.path),
        filesCount: generatedFiles.length,
        framework: detectedFramework,
        id,
        kind: effectiveKind,
        title: effectiveTitle,
      };
    },
  });
