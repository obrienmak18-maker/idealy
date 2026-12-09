import type {
  Artifact,
  Message,
  MissionRun,
  MissionWorkspaceFile,
} from "../types";
import { isAllowedWorkspacePath } from "./runtime/security";

export function getLatestMissionForConversation(
  messages: readonly Message[],
  conversationId: string | null | undefined,
): MissionRun | null {
  if (!conversationId) return null;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.conversationId === conversationId && message.mission) {
      return message.mission;
    }
  }
  return null;
}

/**
 * A workbench belongs to a conversation only when that conversation has an
 * actual mission or code deliverable. Plain chats must not reserve the canvas.
 */
export function hasConversationWorkspace(
  messages: readonly Message[],
  artifacts: readonly Artifact[],
  conversationId: string | null | undefined,
): boolean {
  if (!conversationId) return false;

  return (
    Boolean(getLatestMissionForConversation(messages, conversationId)) ||
    artifacts.some(
      (artifact) =>
        artifact.conversationId === conversationId && artifact.type === "code",
    )
  );
}

function keepLatestFile(
  files: readonly MissionWorkspaceFile[],
): MissionWorkspaceFile[] {
  const byPath = new Map<string, MissionWorkspaceFile>();
  for (const file of files) {
    const safe = isAllowedWorkspacePath(file.path);
    if (!safe.allowed) continue;
    if (file.status && !["saved", "validated"].includes(file.status)) continue;
    const normalized = file.path.replaceAll("\\", "/").replace(/^\/+/, "");
    const current = byPath.get(normalized);
    if (!current || (file.version ?? 0) >= (current.version ?? 0)) {
      byPath.set(normalized, { ...file, path: normalized });
    }
  }
  return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function resolveArtifactPath(
  artifact: Artifact,
  untitledArtifactIndex: number,
): string {
  const title = artifact.title.trim().replaceAll("\\", "/").replace(/^\/+/, "");
  if (title && /(?:^|\/)[^/]+\.[a-z0-9]{1,12}$/i.test(title)) return title;

  const isHtml =
    artifact.language === "html" ||
    artifact.content.includes("<!DOCTYPE") ||
    artifact.content.includes("<html");
  if (title || untitledArtifactIndex === 0) {
    return isHtml ? "index.html" : "src/App.tsx";
  }

  const safeId = artifact.id.replace(/[^a-z0-9_-]/gi, "-") || `${untitledArtifactIndex + 1}`;
  const extension = isHtml ? "html" : artifact.language || "tsx";
  return `src/generated/artifact-${safeId}.${extension}`;
}

export function getConversationWorkspaceFiles(
  messages: readonly Message[],
  artifacts: readonly Artifact[],
  conversationId: string | null | undefined,
): MissionWorkspaceFile[] {
  if (!conversationId) return [];

  const mission = getLatestMissionForConversation(messages, conversationId);
  const missionFiles = mission?.files?.length
    ? keepLatestFile(mission.files)
    : [];

  let untitledArtifactIndex = 0;
  const artifactFiles = artifacts
    .filter((artifact) => {
      if (artifact.conversationId !== conversationId || artifact.type !== "code") {
        return false;
      }
      return true;
    })
    .map((artifact) => {
      const isUntitled = !artifact.title.trim();
      const path = resolveArtifactPath(artifact, untitledArtifactIndex);
      if (isUntitled) untitledArtifactIndex += 1;
      return {
        content: artifact.content,
        language: artifact.language ?? path.split(".").pop() ?? "text",
        path,
        status: "saved" as const,
        version: artifact.createdAt,
      };
    });
  if (!missionFiles.length) return keepLatestFile(artifactFiles);

  // The backend mission snapshot is authoritative for its file paths. Local
  // artifacts supplement missing paths but cannot replace server content.
  const merged = new Map<string, MissionWorkspaceFile>(
    artifactFiles.map((file) => [file.path, file]),
  );
  for (const file of missionFiles) merged.set(file.path, file);
  return [...merged.values()].sort((left, right) =>
    left.path.localeCompare(right.path)
  );
}

export function getPreviewRoutes(files: readonly MissionWorkspaceFile[]) {
  const routes = new Map<string, string>([["/", "Accueil"]]);
  for (const file of files) {
    const normalized = file.path.replaceAll("\\", "/");
    const appMatch = normalized.match(/^(?:src\/)?app\/(.+)\/page\.(?:tsx?|jsx?)$/);
    const pagesMatch = normalized.match(/^(?:src\/)?pages\/(.+)\.(?:tsx?|jsx?)$/);
    const match = appMatch ?? pagesMatch;
    if (!match) continue;
    let route = match[1]
      .split("/")
      .filter((part) => part && !/^\([^)]*\)$/.test(part))
      .map((part) => part.replace(/^\[|\]$/g, ""))
      .join("/");
    if (pagesMatch && (route === "index" || route.endsWith("/index"))) {
      route = route === "index" ? "" : route.slice(0, -"/index".length);
    }
    if (!route) {
      if (pagesMatch && match[1] === "index") routes.set("/", "Accueil");
      continue;
    }
    routes.set(
      `/${route}`,
      route.split("/").at(-1)?.replace(/[-_]/g, " ") || "Page",
    );
  }
  return [...routes.entries()].map(([path, label]) => ({ path, label }));
}
