import { tool, type UIMessageStreamWriter } from "ai";
import type { Session } from "next-auth";
import { z } from "zod";
import { getDocumentById, saveDocument } from "@/lib/db/queries";
import { languageFromMissionFilePath } from "@/lib/idealy/mission-files";
import {
  getWorkspaceManifestRecord,
  normalizeRelativeFilePath,
  reconcileWorkspaceDependencies,
  saveWorkspaceManifestRecord,
  selectPrimaryCodeFile,
} from "@/lib/idealy/workspace-multifile";
import type { ChatMessage } from "@/lib/types";

type EditDocumentProps = {
  session: Session;
  dataStream: UIMessageStreamWriter<ChatMessage>;
};

export const editDocument = ({ session, dataStream }: EditDocumentProps) =>
  tool({
    description:
      "Make a targeted edit to an existing artifact or specific file inside a multi-file workspace by finding and replacing an exact string. Preferred over updateDocument for focused edits and bug fixes.",
    execute: async ({ id, old_string, new_string, replace_all, path }) => {
      const document = await getDocumentById({ id });

      if (!document) {
        return { error: "Document not found" };
      }

      if (document.userId !== session.user?.id) {
        return { error: "Forbidden" };
      }

      // Check if this document backs a multi-file workspace first
      const manifest =
        document.kind === "code" ? await getWorkspaceManifestRecord(id) : null;

      if (manifest && manifest.files.length > 0) {
        const requestedPath = path ? normalizeRelativeFilePath(path) : null;
        const targetIndex = requestedPath
          ? manifest.files.findIndex(
              (f) => normalizeRelativeFilePath(f.path) === requestedPath,
            )
          : manifest.files.findIndex((f) => f.content.includes(old_string));

        const targetFile = targetIndex >= 0 ? manifest.files[targetIndex] : null;
        if (!targetFile || !targetFile.content.includes(old_string)) {
          return {
            error: requestedPath
              ? `old_string not found in ${requestedPath}`
              : "old_string not found in any workspace file",
          };
        }

        const updatedFileContent = replace_all
          ? targetFile.content.replaceAll(old_string, new_string)
          : targetFile.content.replace(old_string, new_string);

        const nextFilesRaw = manifest.files.map((f, idx) =>
          idx === targetIndex ? { ...f, content: updatedFileContent } : f,
        );
        const nextFiles = reconcileWorkspaceDependencies(nextFilesRaw);
        const editedFile = nextFiles[targetIndex];
        const cleanPath = normalizeRelativeFilePath(editedFile.path);
        const lang =
          editedFile.language ?? languageFromMissionFilePath(cleanPath) ?? "text";

        await saveWorkspaceManifestRecord({
          documentId: id,
          files: nextFiles,
          framework: manifest.framework,
          title: document.title,
          userId: document.userId,
        });

        const primaryFile = selectPrimaryCodeFile(nextFiles);
        if (primaryFile) {
          await saveDocument({
            content: primaryFile.content,
            id: document.id,
            kind: document.kind,
            title: document.title,
            userId: document.userId,
          });
        }

        const filePayload = {
          content: editedFile.content,
          language: lang,
          missionId: id,
          path: cleanPath,
          status: "saved" as const,
          version: 2,
        };

        dataStream.write({
          data: {
            eventType: "file_started",
            file: { language: lang, missionId: id, path: cleanPath, status: "writing" as const, version: 2 },
            missionId: id,
            path: cleanPath,
            payload: { language: lang },
            sequence: 1,
          },
          transient: true,
          type: "data-idealy-file-event",
        });
        dataStream.write({
          data: {
            eventType: "file_saved",
            file: filePayload,
            missionId: id,
            path: cleanPath,
            payload: {},
            sequence: 2,
          },
          transient: true,
          type: "data-idealy-file-event",
        });
        dataStream.write({
          data: nextFiles.map((f) => ({ path: f.path, type: f.type ?? "file" })),
          transient: true,
          type: "data-idealy-tree",
        });
        dataStream.write({
          data: {
            eventType: "mission_completed",
            missionId: id,
            payload: { filesCount: nextFiles.length, finalStatus: "ready" },
            sequence: 3,
          },
          transient: true,
          type: "data-idealy-file-event",
        });

        if (primaryFile) {
          dataStream.write({
            data: primaryFile.content,
            transient: true,
            type: "data-codeDelta",
          });
        }
        dataStream.write({ data: null, transient: true, type: "data-finish" });

        return {
          content: `Edited '${cleanPath}' cleanly inside multi-file workspace '${document.title}'.`,
          filesCount: nextFiles.length,
          id,
          kind: document.kind,
          path: cleanPath,
          title: document.title,
        };
      }

      if (!document.content) {
        return { error: "Document has no content" };
      }

      if (!document.content.includes(old_string)) {
        return { error: "old_string not found in document" };
      }

      const updated = replace_all
        ? document.content.replaceAll(old_string, new_string)
        : document.content.replace(old_string, new_string);

      await saveDocument({
        content: updated,
        id: document.id,
        kind: document.kind,
        title: document.title,
        userId: document.userId,
      });

      dataStream.write({
        data: null,
        transient: true,
        type: "data-clear",
      });

      if (document.kind === "code") {
        dataStream.write({
          data: updated,
          transient: true,
          type: "data-codeDelta",
        });
      } else if (document.kind === "sheet") {
        dataStream.write({
          data: updated,
          transient: true,
          type: "data-sheetDelta",
        });
      } else {
        dataStream.write({
          data: updated,
          transient: true,
          type: "data-textDelta",
        });
      }

      dataStream.write({ data: null, transient: true, type: "data-finish" });

      return {
        content:
          document.kind === "code"
            ? "The script has been edited successfully."
            : "The document has been edited successfully.",
        id,
        kind: document.kind,
        title: document.title,
      };
    },
    inputSchema: z.object({
      id: z.string().describe("The ID of the artifact to edit"),
      new_string: z.string().describe("Replacement string"),
      old_string: z
        .string()
        .describe(
          "Exact string to find. Include 3-5 surrounding lines for uniqueness.",
        ),
      path: z
        .string()
        .optional()
        .describe(
          "Optional relative file path inside a multi-file project (e.g. 'src/App.tsx')",
        ),
      replace_all: z
        .boolean()
        .optional()
        .describe(
          "Replace all occurrences instead of just the first (default false)",
        ),
    }),
  });
