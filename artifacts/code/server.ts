import { streamTextDeltaWithFailover } from "@/lib/ai/failover";
import { codePrompt, updateDocumentPrompt } from "@/lib/ai/prompts";
import { createDocumentHandler } from "@/lib/artifacts/server";
import { languageFromMissionFilePath } from "@/lib/idealy/mission-files";
import {
  buildMultiFileSystemInstructions,
  buildMultiFileUpdateInstructions,
  getWorkspaceManifestRecord,
  normalizeRelativeFilePath,
  parseFallbackModelFiles,
  reconcileWorkspaceDependencies,
  resolveMultiFileStack,
  saveWorkspaceManifestRecord,
  selectPrimaryCodeFile,
  type WorkspaceGeneratedFile,
} from "@/lib/idealy/workspace-multifile";
import { generateUUID } from "@/lib/utils";
import { WorkspaceFrameParser } from "../../supabase/functions/_shared/tolerantParsing";

function stripFences(code: string): string {
  return code
    .replace(/^```[\w]*\n?/, "")
    .replace(/\n?```\s*$/, "")
    .trim();
}

function isSafeRelativePath(path: string): boolean {
  const normalized = normalizeRelativeFilePath(path);
  return (
    Boolean(normalized) &&
    normalized.length <= 240 &&
    !normalized.startsWith("/") &&
    !normalized.includes("..") &&
    !/^\.env(\..+)?$/i.test(normalized.split("/").at(-1) ?? "")
  );
}

type StreamEmitter = Parameters<
  Parameters<typeof createDocumentHandler>[0]["onCreateDocument"]
>[0]["dataStream"];

function emitFileLifecycleEvents(
  dataStream: StreamEmitter,
  missionId: string,
  file: WorkspaceGeneratedFile,
  sequenceCounter: { value: number },
  version = 1,
) {
  const cleanPath = normalizeRelativeFilePath(file.path);
  const lang = file.language ?? languageFromMissionFilePath(cleanPath) ?? "text";
  const baseData = {
    content: file.content,
    language: lang,
    missionId,
    path: cleanPath,
    status: "saved" as const,
    version,
  };

  sequenceCounter.value += 1;
  dataStream.write({
    data: {
      eventType: "file_started",
      file: { language: lang, missionId, path: cleanPath, status: "writing" as const, version },
      missionId,
      path: cleanPath,
      payload: { language: lang },
      sequence: sequenceCounter.value,
    },
    transient: true,
    type: "data-idealy-file-event",
  });

  sequenceCounter.value += 1;
  dataStream.write({
    data: {
      eventType: "file_content",
      file: baseData,
      missionId,
      path: cleanPath,
      payload: { bytes: file.content.length },
      sequence: sequenceCounter.value,
    },
    transient: true,
    type: "data-idealy-file-event",
  });

  sequenceCounter.value += 1;
  dataStream.write({
    data: {
      eventType: "file_saved",
      file: baseData,
      missionId,
      path: cleanPath,
      payload: {},
      sequence: sequenceCounter.value,
    },
    transient: true,
    type: "data-idealy-file-event",
  });
}

function streamPrebuiltFiles(
  dataStream: StreamEmitter,
  missionId: string,
  title: string,
  files: WorkspaceGeneratedFile[],
) {
  const seq = { value: 0 };
  dataStream.write({
    data: {
      eventType: "mission_started",
      missionId,
      payload: { filesCount: files.length, title },
      sequence: 0,
    },
    transient: true,
    type: "data-idealy-file-event",
  });

  for (const file of files) {
    if (file.type === "directory") continue;
    emitFileLifecycleEvents(dataStream, missionId, file, seq, 1);
  }

  seq.value += 1;
  dataStream.write({
    data: {
      eventType: "mission_completed",
      missionId,
      payload: { filesCount: files.length, finalStatus: "ready" },
      sequence: seq.value,
    },
    transient: true,
    type: "data-idealy-file-event",
  });

  const primary = selectPrimaryCodeFile(files);
  const primaryContent = primary?.content || files[0]?.content || "";
  dataStream.write({
    data: primaryContent,
    transient: true,
    type: "data-codeDelta",
  });
  return primaryContent;
}

export const codeDocumentHandler = createDocumentHandler<"code">({
  kind: "code",
  onCreateDocument: async ({
    title,
    prompt: userPrompt,
    framework,
    dataStream,
    modelId,
    id,
    files,
    session,
    onFilesGenerated,
  }) => {
    const missionId = id || generateUUID();

    // Explicit pre-built file list passed by caller
    if (files && files.length > 0) {
      const reconciled = reconcileWorkspaceDependencies(files);
      onFilesGenerated?.(reconciled, framework);
      await saveWorkspaceManifestRecord({
        documentId: id,
        files: reconciled,
        framework: framework ?? "react-vite-typescript",
        title,
        userId: session.user?.id,
      });
      return streamPrebuiltFiles(dataStream, missionId, title, reconciled);
    }

    const effectivePrompt = userPrompt?.trim() || title;
    const stack = resolveMultiFileStack(title, effectivePrompt, framework);

    // ─── Multi-file application mode (React/Tailwind/shadcn, Next.js, Vue, Svelte, etc.) ───
    if (stack.isMultiFileApp) {
      const instructions = buildMultiFileSystemInstructions(
        title,
        effectivePrompt,
        stack,
      );
      const generationPrompt = `Project Title: ${title}\nTarget Stack: ${stack.customStackHint || stack.stackLabel}\n\nUser Specifications:\n${effectivePrompt}\n\nGenerate the complete modular multi-file project as NDJSON lines (file_started then file_content for each file). Emit complete source files including package.json (with all required deps), entrypoints, modular components, data/types, and styles.`;

      const seq = { value: 0 };
      const workspaceMap = new Map<string, WorkspaceGeneratedFile>();
      for (const starter of stack.starterFiles) {
        workspaceMap.set(normalizeRelativeFilePath(starter.path), {
          content: starter.content,
          language: starter.language,
          path: normalizeRelativeFilePath(starter.path),
          type: "file",
        });
      }

      dataStream.write({
        data: {
          eventType: "mission_started",
          missionId,
          payload: { framework: stack.stackLabel, title },
          sequence: 0,
        },
        transient: true,
        type: "data-idealy-file-event",
      });

      const parser = new WorkspaceFrameParser();
      const pendingLangByPath = new Map<string, string>();
      const streamedPaths = new Set<string>();
      let rawOutput = "";

      const handleFrames = (frames: ReturnType<WorkspaceFrameParser["feed"]>) => {
        for (const frame of frames) {
          if (frame.type === "file_started" && typeof frame.path === "string") {
            if (!isSafeRelativePath(frame.path)) continue;
            const cleanPath = normalizeRelativeFilePath(frame.path);
            const lang =
              typeof frame.language === "string" && frame.language.trim()
                ? frame.language.trim()
                : languageFromMissionFilePath(cleanPath) ?? "text";
            pendingLangByPath.set(cleanPath, lang);
            seq.value += 1;
            dataStream.write({
              data: {
                eventType: "file_started",
                file: { language: lang, missionId, path: cleanPath, status: "writing" as const, version: 1 },
                missionId,
                path: cleanPath,
                payload: { language: lang },
                sequence: seq.value,
              },
              transient: true,
              type: "data-idealy-file-event",
            });
          } else if (
            frame.type === "file_content" &&
            typeof frame.path === "string" &&
            typeof frame.content === "string" &&
            frame.content.trim()
          ) {
            if (!isSafeRelativePath(frame.path)) continue;
            const cleanPath = normalizeRelativeFilePath(frame.path);
            const lang =
              pendingLangByPath.get(cleanPath) ??
              languageFromMissionFilePath(cleanPath) ??
              "text";
            const fileEntry: WorkspaceGeneratedFile = {
              content: frame.content,
              language: lang,
              path: cleanPath,
              type: "file",
            };
            workspaceMap.set(cleanPath, fileEntry);
            streamedPaths.add(cleanPath);

            seq.value += 1;
            dataStream.write({
              data: {
                eventType: "file_content",
                file: { content: fileEntry.content, language: lang, missionId, path: cleanPath, status: "writing" as const, version: 1 },
                missionId,
                path: cleanPath,
                payload: { bytes: fileEntry.content.length },
                sequence: seq.value,
              },
              transient: true,
              type: "data-idealy-file-event",
            });
            seq.value += 1;
            dataStream.write({
              data: {
                eventType: "file_saved",
                file: { content: fileEntry.content, language: lang, missionId, path: cleanPath, status: "saved" as const, version: 1 },
                missionId,
                path: cleanPath,
                payload: {},
                sequence: seq.value,
              },
              transient: true,
              type: "data-idealy-file-event",
            });

            if (
              cleanPath === "src/App.tsx" ||
              cleanPath === "app/page.tsx" ||
              cleanPath === "src/app/page.tsx" ||
              cleanPath === "index.html"
            ) {
              dataStream.write({
                data: fileEntry.content,
                transient: true,
                type: "data-codeDelta",
              });
            }
          }
        }
      };

      await streamTextDeltaWithFailover({
        instructions,
        maxOutputTokens: 32_768,
        onDelta: (textDelta) => {
          rawOutput += textDelta;
          handleFrames(parser.feed(textDelta));
        },
        primaryModelId: modelId,
        prompt: generationPrompt,
      });

      handleFrames(parser.flush());

      // Tolerate models that ignored NDJSON and emitted <idealyAction type="file"> or single-code output
      if (streamedPaths.size === 0) {
        const fallbackParsed = parseFallbackModelFiles(rawOutput);
        if (fallbackParsed.length > 0) {
          for (const parsedFile of fallbackParsed) {
            if (!isSafeRelativePath(parsedFile.path)) continue;
            const cleanPath = normalizeRelativeFilePath(parsedFile.path);
            workspaceMap.set(cleanPath, parsedFile);
          }
        } else {
          const stripped = stripFences(rawOutput);
          if (stripped) {
            const targetEntryPath =
              stack.scaffoldFramework === "nextjs-react-typescript"
                ? /export\s+default/i.test(stripped)
                  ? "app/page.tsx"
                  : null
                : /export\s+default|<[A-Z]\w*/.test(stripped)
                  ? "src/App.tsx"
                  : /<!doctype|<html/i.test(stripped) && stack.scaffoldFramework === null
                    ? "index.html"
                    : null;
            if (targetEntryPath) {
              workspaceMap.set(targetEntryPath, {
                content: stripped,
                language: languageFromMissionFilePath(targetEntryPath) ?? "tsx",
                path: targetEntryPath,
                type: "file",
              });
            }
          }
        }
      }

      const reconciledFiles = reconcileWorkspaceDependencies(
        Array.from(workspaceMap.values()),
      );

      // Ensure every starter/reconciled file (including package.json updates & shadcn ui components) is emitted cleanly
      for (const file of reconciledFiles) {
        const cleanPath = normalizeRelativeFilePath(file.path);
        const packageUpdated = cleanPath === "package.json";
        if (!streamedPaths.has(cleanPath) || packageUpdated) {
          emitFileLifecycleEvents(
            dataStream,
            missionId,
            file,
            seq,
            packageUpdated && streamedPaths.has(cleanPath) ? 2 : 1,
          );
        }
      }

      dataStream.write({
        data: reconciledFiles.map((f) => ({ path: f.path, type: f.type ?? "file" })),
        transient: true,
        type: "data-idealy-tree",
      });

      seq.value += 1;
      dataStream.write({
        data: {
          eventType: "mission_completed",
          missionId,
          payload: {
            filesCount: reconciledFiles.length,
            finalStatus: "ready",
            framework: stack.stackLabel,
          },
          sequence: seq.value,
        },
        transient: true,
        type: "data-idealy-file-event",
      });

      const primary = selectPrimaryCodeFile(reconciledFiles);
      const primaryContent = primary?.content ?? "";
      dataStream.write({
        data: primaryContent,
        transient: true,
        type: "data-codeDelta",
      });

      onFilesGenerated?.(reconciledFiles, stack.stackLabel);
      await saveWorkspaceManifestRecord({
        documentId: id,
        files: reconciledFiles,
        framework: stack.stackLabel,
        title,
        userId: session.user?.id,
      });

      return primaryContent;
    }

    // ─── Standalone single-file snippet mode (explicit algorithms / SQL / bash / single-script) ───
    let draftContent = "";
    const generationPrompt =
      userPrompt && userPrompt.trim().length > 0
        ? `Task: ${title}\n\nRequirements:\n${userPrompt}\n\nGenerate clean, production-ready code now.`
        : `Task: ${title}\n\nGenerate clean, production-ready code now.`;

    await streamTextDeltaWithFailover({
      instructions: `${codePrompt}\n\nOutput ONLY the clean code. Do NOT wrap in markdown \`\`\` fences. No introductory explanations, no trailing notes.`,
      maxOutputTokens: 16_384,
      onDelta: (textDelta) => {
        draftContent += textDelta;
        dataStream.write({
          data: stripFences(draftContent),
          transient: true,
          type: "data-codeDelta",
        });
      },
      primaryModelId: modelId,
      prompt: generationPrompt,
    });

    const cleanSnippet = stripFences(draftContent);
    onFilesGenerated?.(
      [{ content: cleanSnippet, language: "text", path: title || "snippet.ts", type: "file" }],
      "single-file-script",
    );
    return cleanSnippet;
  },
  onUpdateDocument: async ({
    document,
    description,
    dataStream,
    modelId,
    session,
    existingFiles: passedFiles,
    framework: passedFramework,
    onFilesUpdated,
  }) => {
    const manifest = passedFiles?.length
      ? { files: passedFiles, framework: passedFramework ?? "react-vite-typescript" }
      : await getWorkspaceManifestRecord(document.id);

    // ─── Multi-file update path ───
    if (manifest && manifest.files.length > 1) {
      const instructions = buildMultiFileUpdateInstructions(
        manifest.files,
        manifest.framework,
      );
      const missionId = document.id;
      const workspaceMap = new Map<string, WorkspaceGeneratedFile>(
        manifest.files.map((f) => [normalizeRelativeFilePath(f.path), f]),
      );
      const seq = { value: 0 };
      const updatedPaths = new Set<string>();
      const parser = new WorkspaceFrameParser();
      let rawOutput = "";

      dataStream.write({
        data: {
          eventType: "mission_started",
          missionId,
          payload: { title: document.title, update: true },
          sequence: 0,
        },
        transient: true,
        type: "data-idealy-file-event",
      });

      const applyFrames = (frames: ReturnType<WorkspaceFrameParser["feed"]>) => {
        for (const frame of frames) {
          if (
            frame.type === "file_content" &&
            typeof frame.path === "string" &&
            typeof frame.content === "string" &&
            frame.content.trim()
          ) {
            if (!isSafeRelativePath(frame.path)) continue;
            const cleanPath = normalizeRelativeFilePath(frame.path);
            const lang = languageFromMissionFilePath(cleanPath) ?? "text";
            const fileEntry: WorkspaceGeneratedFile = {
              content: frame.content,
              language: lang,
              path: cleanPath,
              type: "file",
            };
            workspaceMap.set(cleanPath, fileEntry);
            updatedPaths.add(cleanPath);
            emitFileLifecycleEvents(dataStream, missionId, fileEntry, seq, 2);
          }
        }
      };

      await streamTextDeltaWithFailover({
        instructions,
        maxOutputTokens: 24_576,
        onDelta: (textDelta) => {
          rawOutput += textDelta;
          applyFrames(parser.feed(textDelta));
        },
        primaryModelId: modelId,
        prompt: description,
      });
      applyFrames(parser.flush());

      if (updatedPaths.size === 0) {
        const fallbackParsed = parseFallbackModelFiles(rawOutput);
        for (const parsedFile of fallbackParsed) {
          if (!isSafeRelativePath(parsedFile.path)) continue;
          const cleanPath = normalizeRelativeFilePath(parsedFile.path);
          workspaceMap.set(cleanPath, parsedFile);
          updatedPaths.add(cleanPath);
          emitFileLifecycleEvents(dataStream, missionId, parsedFile, seq, 2);
        }
      }

      const reconciled = reconcileWorkspaceDependencies(
        Array.from(workspaceMap.values()),
      );
      dataStream.write({
        data: reconciled.map((f) => ({ path: f.path, type: f.type ?? "file" })),
        transient: true,
        type: "data-idealy-tree",
      });

      seq.value += 1;
      dataStream.write({
        data: {
          eventType: "mission_completed",
          missionId,
          payload: {
            filesCount: reconciled.length,
            finalStatus: "ready",
            updatedCount: updatedPaths.size,
          },
          sequence: seq.value,
        },
        transient: true,
        type: "data-idealy-file-event",
      });

      const primary = selectPrimaryCodeFile(reconciled);
      const primaryContent = primary?.content ?? document.content ?? "";
      dataStream.write({
        data: primaryContent,
        transient: true,
        type: "data-codeDelta",
      });

      onFilesUpdated?.(reconciled, manifest.framework);
      await saveWorkspaceManifestRecord({
        documentId: document.id,
        files: reconciled,
        framework: manifest.framework,
        title: document.title,
        userId: session.user?.id,
      });
      return primaryContent;
    }

    // ─── Single-file update fallback ───
    let draftContent = "";
    await streamTextDeltaWithFailover({
      instructions: `${updateDocumentPrompt(document.content, "code")}\n\nOutput ONLY the complete updated code. No explanations, no markdown fences, no wrapping.`,
      maxOutputTokens: 16_384,
      onDelta: (textDelta) => {
        draftContent += textDelta;
        dataStream.write({
          data: stripFences(draftContent),
          transient: true,
          type: "data-codeDelta",
        });
      },
      primaryModelId: modelId,
      prompt: description,
    });

    return stripFences(draftContent);
  },
});
