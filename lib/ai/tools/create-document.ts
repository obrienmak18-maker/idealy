import { tool, type UIMessageStreamWriter } from "ai";
import type { Session } from "next-auth";
import { z } from "zod";
import {
  artifactKinds,
  documentHandlersByArtifactKind,
} from "@/lib/artifacts/server";
import type { ArtifactKind } from "@/components/chat/artifact";
import type { ChatMessage } from "@/lib/types";
import { generateUUID } from "@/lib/utils";

type CreateDocumentProps = {
  session: Session;
  dataStream: UIMessageStreamWriter<ChatMessage>;
  modelId: string;
};

const fileSchema = z.object({
  path: z
    .string()
    .describe(
      "Relative file path with extension. E.g. 'src/components/Header.tsx', 'package.json', 'src/styles/globals.css'"
    ),
  content: z
    .string()
    .optional()
    .default("")
    .describe("Full text or source code content of the file."),
  type: z
    .enum(["file", "directory"])
    .optional()
    .default("file")
    .describe("Element type — always 'file' for code files"),
});

export const createDocument = ({
  session,
  dataStream,
  modelId,
}: CreateDocumentProps) =>
  tool({
    description:
      "Create an artifact or web application workspace. For web apps, dashboards, websites, or landing pages (kind: 'code'), call createDocument with a concise title and rich prompt specifications; Idealy handles streaming code generation and multi-file scaffolding.",
    inputSchema: z.object({
      kind: z
        .enum(artifactKinds)
        .describe(
          "REQUIRED. 'code' for applications, landing pages, websites, dashboards; 'text' for documents/essays; 'sheet' for spreadsheets"
        ),
      title: z.string().describe("A concise descriptive title for the artifact"),
      prompt: z
        .string()
        .describe(
          "Detailed specifications, tech stack, visual sections, layout, colors, and interactive features for the application or document"
        ),
    }),
    execute: async ({ title, kind, prompt }) => {
      const files: Array<{ path: string; content: string; type?: "file" | "directory" }> = [];
      const id = generateUUID();

      // Robust fallback defaults: never let undefined crash the execution
      const effectiveKind: ArtifactKind =
        kind && (artifactKinds as readonly string[]).includes(kind)
          ? (kind as ArtifactKind)
          : "code";
      const effectiveTitle =
        typeof title === "string" && title.trim().length > 0
          ? title.trim()
          : "Studio IA";
      const effectivePrompt =
        typeof prompt === "string" && prompt.trim().length > 0
          ? prompt.trim()
          : effectiveTitle;

      // 1. Initialise artifact in UI
      dataStream.write({ data: effectiveKind, transient: true, type: "data-kind" });
      dataStream.write({ data: id, transient: true, type: "data-id" });
      dataStream.write({ data: effectiveTitle, transient: true, type: "data-title" });
      dataStream.write({ data: null, transient: true, type: "data-clear" });

      // 2. For code projects, ensure .idealy config dir exists ONLY when real app files were provided
      const hasCustomAppFiles = files.some((f) => !f.path.startsWith(".idealy/"));
      const updatedFiles = [...files];
      if (effectiveKind === "code" && hasCustomAppFiles) {
        const hasIdealyConfig = updatedFiles.some((f) =>
          f.path.startsWith(".idealy/")
        );
        if (!hasIdealyConfig) {
          updatedFiles.push(
            {
              path: ".idealy/project.json",
              content: JSON.stringify(
                {
                  projectId: id,
                  title: effectiveTitle,
                  createdAt: new Date().toISOString(),
                  framework: "react-tailwind",
                },
                null,
                2
              ),
              type: "file",
            },
            {
              path: ".idealy/rules.md",
              content:
                "# Idealy Project Rules\n- Use modular architecture.\n- Maintain high code quality.\n- All components must be fully interactive.",
              type: "file",
            }
          );
        }
      }

      // 3. Notify the client of the file tree structure
      if (updatedFiles.length > 0) {
        dataStream.write({
          data: updatedFiles.map((f) => ({ path: f.path, type: f.type ?? "file" })),
          transient: true,
          type: "data-idealy-tree",
        });
      }

      // 4. Run the document handler (generates + streams the main code)
      const documentHandler =
        documentHandlersByArtifactKind.find((dh) => dh.kind === effectiveKind) ??
        documentHandlersByArtifactKind.find((dh) => dh.kind === "code")!;

      let capturedCode = "";
      const trackingStream: UIMessageStreamWriter<ChatMessage> = {
        ...dataStream,
        write: (chunk) => {
          if (chunk.type === "data-codeDelta" && typeof chunk.data === "string") {
            capturedCode = chunk.data;
          }
          return dataStream.write(chunk);
        },
      };

      await documentHandler.onCreateDocument({
        dataStream: trackingStream,
        files: hasCustomAppFiles && updatedFiles.length > 0 ? updatedFiles : undefined,
        id,
        modelId,
        prompt: effectivePrompt,
        session,
        title: effectiveTitle,
      });

      // Emit a clean modular tree when code was streamed directly in single-pass mode
      if (effectiveKind === "code" && !hasCustomAppFiles && capturedCode.trim()) {
        const scaffoldFiles = [
          { path: "index.html", content: capturedCode, type: "file" as const },
          {
            path: ".idealy/project.json",
            content: JSON.stringify(
              {
                projectId: id,
                title: effectiveTitle,
                createdAt: new Date().toISOString(),
                framework: "html-tailwind",
              },
              null,
              2
            ),
            type: "file" as const,
          },
          {
            path: ".idealy/rules.md",
            content:
              "# Idealy Engineering Standards\n- Responsive 390px+ UI\n- Explicit error recovery states\n- Semantic accessible markup",
            type: "file" as const,
          },
        ];
        updatedFiles.push(...scaffoldFiles);
        dataStream.write({
          data: scaffoldFiles.map((f) => ({ path: f.path, type: f.type })),
          transient: true,
          type: "data-idealy-tree",
        });
      }

      dataStream.write({ data: null, transient: true, type: "data-finish" });

      // Additive Cloud Firestore sync (non-blocking)
      if (updatedFiles.length > 0) {
        import("@/lib/firebase/firestore-sync")
          .then(({ syncProjectToFirestoreServer }) =>
            syncProjectToFirestoreServer({
              files: updatedFiles,
              metadata: { framework: "react-tailwind", modelId },
              projectId: id,
              title: effectiveTitle,
              userId: session.user?.id,
            })
          )
          .catch(() => {});
      }

      return {
        content:
          effectiveKind === "code"
            ? `Project '${effectiveTitle}' with ${updatedFiles.length} files was created successfully.`
            : "A document was created and is now visible to the user.",
        id,
        kind: effectiveKind,
        title: effectiveTitle,
        filesCount: updatedFiles.length,
      };
    },
  });
