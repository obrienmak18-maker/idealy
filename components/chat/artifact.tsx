import type { UseChatHelpers } from "@ai-sdk/react";
import equal from "fast-deep-equal";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronRight,
  FileCode2,
  FileJson,
  Folder,
  TerminalSquare,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  type Dispatch,
  memo,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import useSWR, { useSWRConfig } from "swr";
import { useWindowSize } from "usehooks-ts";
import { codeArtifact } from "@/artifacts/code/client";
import { imageArtifact } from "@/artifacts/image/client";
import { sheetArtifact } from "@/artifacts/sheet/client";
import { textArtifact } from "@/artifacts/text/client";
import { useArtifact } from "@/hooks/use-artifact";
import type { Document, Vote } from "@/lib/db/schema";
import type { MissionFile } from "@/lib/idealy/mission-files";
import {
  compileProjectPreview,
  extractAvailableRoutes,
} from "@/lib/idealy/preview-compiler";
import { voiesCatalog } from "@/lib/idealy/voies-catalog";
import { useGamificationStore } from "@/lib/stores/use-gamification-store";
import type { Attachment, ChatMessage } from "@/lib/types";
import { fetcher } from "@/lib/utils";
import { VersionFooter } from "./version-footer";
import type { VisibilityType } from "./visibility-selector";

const DatabaseInspector = dynamic(
  () => import("./database-inspector").then((m) => m.DatabaseInspector),
  {
    loading: () => (
      <div className="flex h-full items-center justify-center p-8 text-xs text-muted-foreground">
        Chargement de la base de données…
      </div>
    ),
    ssr: false,
  }
);

import {
  type InspectedElement,
  VISUAL_INSPECTOR_IFRAME_SCRIPT,
  VisualInspectorBar,
} from "./visual-inspector";

export const artifactDefinitions = [
  textArtifact,
  codeArtifact,
  imageArtifact,
  sheetArtifact,
];
export type ArtifactKind = (typeof artifactDefinitions)[number]["kind"];

export type UIArtifact = {
  title: string;
  documentId: string;
  kind: ArtifactKind;
  content: string;
  preview?: string;
  isVisible: boolean;
  status: "streaming" | "idle";
  boundingBox: {
    top: number;
    left: number;
    width: number;
    height: number;
  };
};

function missionFileStatusLabel(status: MissionFile["status"]) {
  switch (status) {
    case "pending":
      return "En attente";
    case "writing":
      return "Écriture";
    case "saved":
      return "Enregistré";
    case "validated":
      return "Validé";
    case "error":
      return "Erreur";
  }
}

function PureArtifact({
  addToolApprovalResponse: _addToolApprovalResponse,
  chatId: _chatId,
  input: _input,
  setInput,
  status,
  stop,
  attachments: _attachments,
  setAttachments: _setAttachments,
  sendMessage,
  messages: _messages,
  setMessages,
  regenerate: _regenerate,
  votes: _votes,
  isReadonly: _isReadonly,
  selectedVisibilityType: _selectedVisibilityType,
  selectedModelId: _selectedModelId,
}: {
  addToolApprovalResponse: UseChatHelpers<ChatMessage>["addToolApprovalResponse"];
  chatId: string;
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  status: UseChatHelpers<ChatMessage>["status"];
  stop: UseChatHelpers<ChatMessage>["stop"];
  attachments: Attachment[];
  setAttachments: Dispatch<SetStateAction<Attachment[]>>;
  messages: ChatMessage[];
  setMessages: UseChatHelpers<ChatMessage>["setMessages"];
  votes: Vote[] | undefined;
  sendMessage: UseChatHelpers<ChatMessage>["sendMessage"];
  regenerate: UseChatHelpers<ChatMessage>["regenerate"];
  isReadonly: boolean;
  selectedVisibilityType: VisibilityType;
  selectedModelId: string;
}) {
  const { artifact, setArtifact, metadata, setMetadata } = useArtifact(_chatId);
  const { currentWay } = useGamificationStore();
  const activeWayData = voiesCatalog[currentWay] ?? voiesCatalog.ninja;
  const builderAgent =
    activeWayData.agents.find((agent) =>
      agent.role.toLowerCase().includes("builder")
    ) ?? activeWayData.agents[1];
  const reviewerAgent =
    activeWayData.agents.find((agent) =>
      /review|qa|audit|vérification/i.test(agent.role)
    ) ?? activeWayData.agents[activeWayData.agents.length - 1];
  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

  const {
    data: documents,
    isLoading: isDocumentsFetching,
    mutate: mutateDocuments,
  } = useSWR<Document[]>(
    artifact.documentId !== "init" && artifact.status !== "streaming" && !isDemoMode
      ? `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/document?id=${artifact.documentId}`
      : null,
    fetcher
  );
  const missionId =
    typeof metadata?.missionId === "string" ? metadata.missionId : null;
  const missionSquadStatus =
    typeof metadata?.missionSquadStatus === "string"
      ? metadata.missionSquadStatus
      : undefined;
  const missionActiveAgentName =
    typeof metadata?.missionActiveAgentName === "string"
      ? metadata.missionActiveAgentName
      : null;
  const missionActiveAgentRole =
    typeof metadata?.missionActiveAgentRole === "string"
      ? metadata.missionActiveAgentRole
      : null;
  const missionFileSequence = Number(metadata?.missionFileLastSequence ?? 0);
  const missionWorkspaceKey =
    missionId && !isDemoMode
      ? `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/idealy/missions/${missionId}/files?afterSequence=${missionFileSequence}`
      : null;
  const { data: missionWorkspace } = useSWR<{
    files: MissionFile[];
    lastSequence: number;
  }>(missionWorkspaceKey, fetcher, { shouldRetryOnError: false });

  const [mode, setMode] = useState<"edit" | "diff">("edit");
  const [activeView, setActiveView] = useState<
    "preview" | "code" | "console" | "database"
  >("preview");
  const [consoleTab, setConsoleTab] = useState<"console" | "network" | "build">(
    "console"
  );
  const [previewPath, setPreviewPath] = useState("/");
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">(
    "desktop"
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [document, setDocument] = useState<Document | null>(null);
  const [currentVersionIndex, setCurrentVersionIndex] = useState(-1);
  const [selectedMissionFilePath, setSelectedMissionFilePath] = useState<
    string | null
  >(null);
  const missionFiles = Array.isArray(metadata?.missionFiles)
    ? (metadata.missionFiles as MissionFile[])
    : [];
  // The workspace stores every immutable version. The editor tree must show
  // one row per path, always selecting the highest version for that path.
  const latestMissionFiles = useMemo(() => {
    const byPath = new Map<string, MissionFile>();
    for (const file of missionFiles) {
      const previous = byPath.get(file.path);
      if (!previous || file.version > previous.version) {
        byPath.set(file.path, file);
      }
    }
    // Only list files returned by the persisted mission workspace. The live preview can still
    // render a single streamed artifact, but it must not invent a package, README or components.
    return Array.from(byPath.values()).sort((left, right) =>
      left.path.localeCompare(right.path)
    );
  }, [
    missionFiles,
    artifact.kind,
    artifact.content,
    artifact.status,
    missionId,
    artifact.documentId,
  ]);

  // Auto-select first file if none is explicitly selected
  useEffect(() => {
    if (!selectedMissionFilePath && latestMissionFiles.length > 0) {
      const primary =
        latestMissionFiles.find(
          (f) => f.path === "src/App.tsx" || f.path === "index.html"
        ) ?? latestMissionFiles[0];
      setSelectedMissionFilePath(primary.path);
    }
  }, [selectedMissionFilePath, latestMissionFiles]);

  const selectedMissionFile = latestMissionFiles.find(
    (file) => file.path === selectedMissionFilePath
  );
  const selectedMissionFileContent = useMemo(() => {
    if (!selectedMissionFilePath) {
      return;
    }
    const matching = missionFiles
      .filter(
        (file) =>
          file.path === selectedMissionFilePath &&
          typeof file.content === "string"
      )
      .sort((left, right) => right.version - left.version)[0]?.content;
    if (matching !== undefined) {
      return matching;
    }
    return latestMissionFiles.find(
      (file) => file.path === selectedMissionFilePath
    )?.content;
  }, [selectedMissionFilePath, missionFiles, latestMissionFiles]);

  const [isInspectorActive, setIsInspectorActive] = useState(false);
  const [inspectedElement, setInspectedElement] =
    useState<InspectedElement | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    window.document.documentElement.toggleAttribute(
      "data-idealy-canvas-expanded",
      isExpanded
    );
    return () => {
      window.document.documentElement.removeAttribute(
        "data-idealy-canvas-expanded"
      );
    };
  }, [isExpanded]);

  const artifactContentRef = useRef<HTMLDivElement>(null);
  const previewHtmlForFrameRef = useRef("");
  const userScrolledArtifact = useRef(false);
  const [isContentDirty, setIsContentDirty] = useState(false);
  const openPreviewWindowForEvents = useCallback(() => {
    // Keep window.open in the original click stack so browser popup protection
    // does not silently discard a valid user action.
    let html = previewHtmlForFrameRef.current || artifact.preview || "";
    if (!html.trim()) {
      toast.error(
        "L’aperçu n’est pas encore prêt. Attends la génération du premier fichier."
      );
      return;
    }

    const appTitle = artifact.title || "Application";
    const appFavicon = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%236366f1'><rect width='24' height='24' rx='6' fill='%230f172a'/><path d='M12 4L20 20H4L12 4Z' fill='%2338bdf8'/></svg>">`;

    if (html.includes("<title>")) {
      html = html.replace(
        /<title>.*?<\/title>/gi,
        `<title>${appTitle}</title>`
      );
    } else if (html.includes("<head>")) {
      html = html.replace("<head>", `<head><title>${appTitle}</title>`);
    }
    if (html.includes("</head>")) {
      html = html.replace("</head>", `${appFavicon}</head>`);
    }

    const previewWindow = window.open("about:blank", "_blank");
    if (!previewWindow) {
      toast.error(
        "Le navigateur a bloqué l’ouverture du nouvel onglet. Autorise les fenêtres surgissantes pour Idealy, puis réessaie."
      );
      return;
    }

    // The generated preview is a standalone snapshot and does not need opener access.
    previewWindow.opener = null;
    previewWindow.document.open();
    previewWindow.document.write(html);
    previewWindow.document.close();
    try {
      previewWindow.document.title = appTitle;
    } catch {
      // ignore cross-origin timing
    }
  }, [artifact.preview, artifact.title]);

  useEffect(() => {
    const handleView = (event: Event) => {
      const nextView = (
        event as CustomEvent<"preview" | "code" | "data" | "database">
      ).detail;
      setActiveView(nextView === "data" ? "database" : nextView);
    };
    const handleDevice = (event: Event) =>
      setViewport(
        (event as CustomEvent<"desktop" | "tablet" | "mobile">).detail
      );
    const handleRefresh = () => setPreviewKey((key) => key + 1);
    const handlePreviewPage = (event: Event) => {
      const nextPath = (event as CustomEvent<string>).detail;
      setPreviewPath(nextPath?.startsWith("/") ? nextPath : "/");
    };
    const handleShowConsole = () => {
      setConsoleTab("console");
      setActiveView("console");
    };
    const handleToggleFullscreen = () => setIsExpanded((value) => !value);
    const handleOpenPreview = () => openPreviewWindowForEvents();

    const handleToggleInspector = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      const nextActive =
        detail === "true"
          ? true
          : detail === "false"
            ? false
            : !isInspectorActive;
      setIsInspectorActive(nextActive);
      if (!nextActive) {
        setInspectedElement(null);
      }
      previewIframeRef.current?.contentWindow?.postMessage(
        { enabled: nextActive, type: "idealy:set-inspector-mode" },
        "*"
      );
    };

    const handleIframeMessage = (event: MessageEvent) => {
      if (
        event.data?.type === "idealy:preview-navigate" &&
        event.source === previewIframeRef.current?.contentWindow
      ) {
        const nextPath = event.data.path;
        setPreviewPath(
          typeof nextPath === "string" && nextPath.startsWith("/")
            ? nextPath
            : "/"
        );
        return;
      }
      if (event.data?.type === "idealy:element-inspected") {
        setInspectedElement({
          classes: event.data.classes,
          dimensions: event.data.dimensions,
          selector: event.data.selector,
          tag: event.data.tag,
          textExcerpt: event.data.textExcerpt,
        });
      }
    };

    const handleSetChatInput = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === "string") {
        setInput((prev) => `${detail}${prev ? ` ${prev}` : ""}`);
      }
    };

    window.addEventListener("idealy:set-view", handleView);
    window.addEventListener("idealy:set-device", handleDevice);
    window.addEventListener("idealy:refresh-preview", handleRefresh);
    window.addEventListener("idealy:set-preview-page", handlePreviewPage);
    window.addEventListener("idealy:show-console", handleShowConsole);
    window.addEventListener("idealy:toggle-fullscreen", handleToggleFullscreen);
    window.addEventListener("idealy:open-preview", handleOpenPreview);
    window.addEventListener("idealy:toggle-inspector", handleToggleInspector);
    window.addEventListener("idealy:set-chat-input", handleSetChatInput);
    window.addEventListener("message", handleIframeMessage);

    return () => {
      window.removeEventListener("idealy:set-view", handleView);
      window.removeEventListener("idealy:set-device", handleDevice);
      window.removeEventListener("idealy:refresh-preview", handleRefresh);
      window.removeEventListener("idealy:set-preview-page", handlePreviewPage);
      window.removeEventListener("idealy:show-console", handleShowConsole);
      window.removeEventListener(
        "idealy:toggle-fullscreen",
        handleToggleFullscreen
      );
      window.removeEventListener("idealy:open-preview", handleOpenPreview);
      window.removeEventListener(
        "idealy:toggle-inspector",
        handleToggleInspector
      );
      window.removeEventListener("idealy:set-chat-input", handleSetChatInput);
      window.removeEventListener("message", handleIframeMessage);
    };
  }, [openPreviewWindowForEvents, isInspectorActive, setInput]);

  useEffect(() => {
    if (artifact.status !== "streaming") {
      userScrolledArtifact.current = false;
      return;
    }
    if (userScrolledArtifact.current) {
      return;
    }
    const el = artifactContentRef.current;
    if (!el) {
      return;
    }
    el.scrollTo({ top: el.scrollHeight });
  }, [artifact.status]);

  useEffect(() => {
    if (!missionWorkspace?.files?.length) {
      return;
    }
    setMetadata((current: Record<string, unknown> | null) => {
      const currentSequence = Number(current?.missionFileLastSequence ?? 0);
      const currentFiles = Array.isArray(current?.missionFiles)
        ? (current.missionFiles as MissionFile[])
        : [];
      const currentBelongsToMission = current?.missionId === missionId;
      const hasCompleteWorkspace =
        currentFiles.length >= missionWorkspace.files.length;
      if (
        currentBelongsToMission &&
        currentSequence >= missionWorkspace.lastSequence &&
        hasCompleteWorkspace
      ) {
        return current;
      }
      return {
        ...(current ?? {}),
        missionFileLastSequence: missionWorkspace.lastSequence,
        missionFiles: missionWorkspace.files,
        missionId,
      };
    });
  }, [missionWorkspace, setMetadata]);

  useEffect(() => {
    if (latestMissionFiles.length === 0) {
      return;
    }
    const selectedFile = latestMissionFiles.find(
      (file) =>
        file.path === selectedMissionFilePath && file.content !== undefined
    );
    const firstAvailableFile = latestMissionFiles.find(
      (file) => file.content !== undefined && file.status !== "error"
    );
    if (!selectedFile && firstAvailableFile) {
      setSelectedMissionFilePath(firstAvailableFile.path);
    }
  }, [latestMissionFiles, selectedMissionFilePath]);

  useEffect(() => {
    if (documents && documents.length > 0) {
      const mostRecentDocument = documents.at(-1);

      if (mostRecentDocument) {
        setDocument(mostRecentDocument);
        setCurrentVersionIndex(documents.length - 1);
        if (artifact.status === "streaming" || !isContentDirty) {
          setArtifact((currentArtifact) => ({
            ...currentArtifact,
            content: mostRecentDocument.content ?? "",
          }));
        }
      }
    }
  }, [documents, setArtifact, artifact.status, isContentDirty]);

  useEffect(() => {
    mutateDocuments();
  }, [mutateDocuments]);

  const { mutate } = useSWRConfig();

  const handleContentChange = useCallback(
    (updatedContent: string) => {
      if (!artifact) {
        return;
      }

      if (isDemoMode) {
        setArtifact((currentArtifact) => ({
          ...currentArtifact,
          content: updatedContent,
        }));
        setIsContentDirty(false);
        return;
      }

      mutate<Document[]>(
        `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/document?id=${artifact.documentId}`,
        async (currentDocuments) => {
          if (!currentDocuments) {
            return [];
          }

          const currentDocument = currentDocuments.at(-1);

          if (!currentDocument?.content) {
            setIsContentDirty(false);
            return currentDocuments;
          }

          if (currentDocument.content === updatedContent) {
            setIsContentDirty(false);
            return currentDocuments;
          }

          await fetch(
            `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/document?id=${artifact.documentId}`,
            {
              body: JSON.stringify({
                content: updatedContent,
                isManualEdit: true,
                kind: artifact.kind,
                title: artifact.title,
              }),
              method: "POST",
            }
          );

          setIsContentDirty(false);

          return currentDocuments.map((doc, i) =>
            i === currentDocuments.length - 1
              ? { ...doc, content: updatedContent }
              : doc
          );
        },
        { revalidate: false }
      );
    },
    [artifact, isDemoMode, mutate, setArtifact]
  );

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingEditorSaveRef = useRef<{
    content: string;
    key: string;
    target: { missionId: string | null; path: string; version: number } | null;
  } | null>(null);
  const missionFileVersionsRef = useRef(new Map<string, number>());
  const missionFileSaveQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    for (const file of latestMissionFiles) {
      const key = `${file.missionId}:${file.path}`;
      const cachedVersion = missionFileVersionsRef.current.get(key) ?? 0;
      if (file.version > cachedVersion) {
        missionFileVersionsRef.current.set(key, file.version);
      }
    }
  }, [latestMissionFiles]);

  const persistMissionFileContent = useCallback(
    async (
      updatedContent: string,
      target: { missionId: string | null; path: string; version: number }
    ) => {
      if (isDemoMode) {
        const previous = latestMissionFiles.find(
          (file) => file.path === target.path
        );
        const missionIdForFile =
          target.missionId ?? previous?.missionId ?? "local-demo";
        const nextVersion =
          Math.max(previous?.version ?? 0, target.version) + 1;
        const file: MissionFile = {
          ...(previous ?? {
            missionId: missionIdForFile,
            path: target.path,
            status: "saved" as const,
            version: 0,
          }),
          content: updatedContent,
          missionId: missionIdForFile,
          path: target.path,
          status: "saved",
          updatedAt: new Date().toISOString(),
          version: nextVersion,
        };
        setMetadata((current: Record<string, unknown> | null) => {
          const files = Array.isArray(current?.missionFiles)
            ? (current.missionFiles as MissionFile[])
            : [];
          return {
            ...(current ?? {}),
            missionFiles: [
              ...files.filter(
                (entry) =>
                  !(
                    entry.missionId === file.missionId &&
                    entry.path === file.path &&
                    entry.version === file.version
                  )
              ),
              file,
            ],
            missionReplayNonce: Number(current?.missionReplayNonce ?? 0) + 1,
          };
        });
        missionFileVersionsRef.current.set(
          `${missionIdForFile}:${target.path}`,
          nextVersion
        );
        setIsContentDirty(false);
        toast.info(
          "Modification conservée dans cette session de démonstration uniquement."
        );
        return;
      }

      if (!target.missionId) {
        handleContentChange(updatedContent);
        return;
      }

      const versionKey = `${target.missionId}:${target.path}`;
      const expectedVersion = Math.max(
        target.version,
        missionFileVersionsRef.current.get(versionKey) ?? target.version
      );
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/idealy/missions/${encodeURIComponent(target.missionId)}/files/edit`,
        {
          body: JSON.stringify({
            content: updatedContent,
            expectedVersion,
            path: target.path,
          }),
          headers: { "Content-Type": "application/json" },
          method: "PATCH",
        }
      );
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        file?: MissionFile;
        lastSequence?: number | null;
      } | null;

      if (!response.ok || !payload?.file) {
        toast.error(
          payload?.error ??
            "Le fichier n’a pas pu être enregistré. Réessaie après avoir rechargé le workspace."
        );
        return;
      }

      const savedFile = payload.file;
      missionFileVersionsRef.current.set(versionKey, savedFile.version);
      setMetadata((current: Record<string, unknown> | null) => {
        const files = Array.isArray(current?.missionFiles)
          ? (current.missionFiles as MissionFile[])
          : [];
        return {
          ...(current ?? {}),
          missionFileLastSequence: Math.max(
            Number(current?.missionFileLastSequence ?? 0),
            Number(payload.lastSequence ?? 0)
          ),
          missionFileStatus: "file_saved",
          missionFiles: [
            ...files.filter(
              (entry) =>
                !(
                  entry.missionId === savedFile.missionId &&
                  entry.path === savedFile.path &&
                  entry.version === savedFile.version
                )
            ),
            savedFile,
          ],
          missionReplayNonce: Number(current?.missionReplayNonce ?? 0) + 1,
        };
      });
      setIsContentDirty(false);
    },
    [handleContentChange, isDemoMode, latestMissionFiles, setMetadata]
  );

  const queueMissionFileSave = useCallback(
    (
      updatedContent: string,
      target: { missionId: string | null; path: string; version: number }
    ) => {
      const save = missionFileSaveQueueRef.current.then(async () => {
        try {
          await persistMissionFileContent(updatedContent, target);
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : "L’enregistrement du fichier a échoué."
          );
        }
      });
      missionFileSaveQueueRef.current = save;
    },
    [persistMissionFileContent]
  );

  const flushPendingEditorSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingEditorSaveRef.current;
    pendingEditorSaveRef.current = null;
    if (!pending) {
      return;
    }
    if (pending.target) {
      queueMissionFileSave(pending.content, pending.target);
    } else {
      handleContentChange(pending.content);
    }
  }, [handleContentChange, queueMissionFileSave]);

  const saveContent = useCallback(
    (updatedContent: string, debounce: boolean) => {
      setIsContentDirty(true);
      const target =
        selectedMissionFilePath &&
        selectedMissionFile &&
        (missionId || isDemoMode)
          ? {
              missionId,
              path: selectedMissionFilePath,
              version: selectedMissionFile.version,
            }
          : null;
      const key = target
        ? `${target.missionId ?? "local-demo"}:${target.path}`
        : `document:${artifact.documentId}`;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        if (pendingEditorSaveRef.current?.key !== key) {
          flushPendingEditorSave();
        }
      }

      pendingEditorSaveRef.current = {
        content: updatedContent,
        key,
        target,
      };

      if (debounce) {
        saveTimerRef.current = setTimeout(() => {
          saveTimerRef.current = null;
          const pending = pendingEditorSaveRef.current;
          pendingEditorSaveRef.current = null;
          if (!pending) {
            return;
          }
          if (pending.target) {
            queueMissionFileSave(pending.content, pending.target);
          } else {
            handleContentChange(pending.content);
          }
        }, 2000);
      } else {
        flushPendingEditorSave();
      }
    },
    [
      artifact.documentId,
      flushPendingEditorSave,
      handleContentChange,
      isDemoMode,
      missionId,
      queueMissionFileSave,
      selectedMissionFile,
      selectedMissionFilePath,
    ]
  );

  const getDocumentContentById = useCallback(
    (index: number) => {
      if (!documents) {
        return "";
      }
      if (!documents[index]) {
        return "";
      }
      return documents[index].content ?? "";
    },
    [documents]
  );

  const handleVersionChange = useCallback(
    (type: "next" | "prev" | "toggle" | "latest") => {
      if (!documents) {
        return;
      }

      if (type === "latest") {
        setCurrentVersionIndex(documents.length - 1);
        setMode("edit");
      }

      if (type === "toggle") {
        setMode((currentMode) => (currentMode === "edit" ? "diff" : "edit"));
      }

      if (type === "prev") {
        if (currentVersionIndex > 0) {
          setCurrentVersionIndex((index) => index - 1);
        }
      } else if (
        type === "next" &&
        currentVersionIndex < documents.length - 1
      ) {
        setCurrentVersionIndex((index) => index + 1);
      }
    },
    [currentVersionIndex, documents]
  );

  const handleArtifactScroll = useCallback(() => {
    const el = artifactContentRef.current;
    if (!el) {
      return;
    }
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    userScrolledArtifact.current = !atBottom;
  }, []);

  const handleClose = useCallback(() => {
    setArtifact((prev) => ({ ...prev, isVisible: false }));
  }, [setArtifact]);

  const [isToolbarVisible, setIsToolbarVisible] = useState(true);

  const isCurrentVersion =
    documents && documents.length > 0
      ? currentVersionIndex === documents.length - 1
      : true;

  const { width: windowWidth, height: windowHeight } = useWindowSize({
    initializeWithValue: false,
  });
  const isMobile = windowWidth ? windowWidth < 768 : false;

  const artifactDefinition = artifactDefinitions.find(
    (definition) => definition.kind === artifact.kind
  );

  if (!artifactDefinition) {
    throw new Error("Artifact definition not found!");
  }

  useEffect(() => {
    if (artifact.documentId !== "init" && artifactDefinition.initialize) {
      artifactDefinition.initialize({
        documentId: artifact.documentId,
        setMetadata,
      });
    }
  }, [artifact.documentId, artifactDefinition, setMetadata]);

  const compiledPreview = useMemo(() => {
    const hasMissionSource = missionFiles.some(
      (file) =>
        typeof file.content === "string" && file.content.trim().length > 0
    );

    // For a generated project, always compile the selected route from the
    // persisted versioned workspace. A stale artifact.preview must not pin the
    // iframe to an older page after the user changes the route or edits a file.
    if (artifact.kind === "code" && hasMissionSource) {
      return compileProjectPreview({
        activePath: previewPath,
        files: missionFiles,
        isStreaming: artifact.status === "streaming",
        projectTitle: artifact.title || "Application",
        singleCodeContent: artifact.content,
      });
    }

    if (artifact.preview) {
      return {
        availableRoutes: extractAvailableRoutes(missionFiles),
        html: artifact.preview,
        status: "ready" as const,
      };
    }

    return compileProjectPreview({
      activePath: previewPath,
      files: missionFiles,
      isStreaming: artifact.status === "streaming",
      projectTitle: artifact.title || "Application",
      singleCodeContent: artifact.content,
    });
  }, [
    artifact.kind,
    artifact.preview,
    artifact.content,
    artifact.status,
    missionFiles,
    previewPath,
  ]);

  const previewHtml = compiledPreview.html;
  const previewScrollbarStyle =
    "<style>html{scrollbar-width:none;-ms-overflow-style:none}html::-webkit-scrollbar,body::-webkit-scrollbar{width:0;height:0;display:none}body{overflow-x:hidden}</style>";
  const previewHtmlForFrame = previewHtml.includes("</head>")
    ? previewHtml.replace("</head>", `${previewScrollbarStyle}</head>`)
    : `${previewScrollbarStyle}${previewHtml}`;
  // A srcDoc document resolves links against the parent page, so a generated
  // <a href="/pricing"> would load the host app (Next.js 404) inside the
  // preview. Keep navigation inside the preview and report it to the parent.
  const previewNavigationGuardScript = `<script id="idealy-preview-navigation-guard">(function(){function toPath(h){try{var u=new URL(h,"http://idealy.preview");return u.origin==="http://idealy.preview"?u.pathname+u.search:null}catch(e){return null}}document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;if(!a)return;var h=a.getAttribute("href")||"";if(h.charAt(0)==="#"||/^(mailto:|tel:|javascript:)/i.test(h))return;e.preventDefault();var p=toPath(h);if(p!==null){window.parent.postMessage({type:"idealy:preview-navigate",path:p},"*")}else if(/^https?:/i.test(h)){window.open(h,"_blank","noopener,noreferrer")}},true);document.addEventListener("submit",function(e){e.preventDefault()},true)})();</script>`;
  const previewPathScript = `<script>try{history.replaceState({},'',${JSON.stringify(previewPath)});document.documentElement.dataset.idealyPath=${JSON.stringify(previewPath)};document.title=${JSON.stringify(previewPath === "/" ? artifact.title || "Application" : `${previewPath.slice(1)} · ${artifact.title || "Application"}`)};}catch{}</script>`;
  const previewHtmlForFrameWithPath = previewHtmlForFrame.includes("</body>")
    ? previewHtmlForFrame.replace(
        "</body>",
        `${previewNavigationGuardScript}${previewPathScript}${VISUAL_INSPECTOR_IFRAME_SCRIPT}</body>`
      )
    : `${previewHtmlForFrame}${previewNavigationGuardScript}${previewPathScript}${VISUAL_INSPECTOR_IFRAME_SCRIPT}`;
  previewHtmlForFrameRef.current = previewHtmlForFrameWithPath;

  if (!artifact.isVisible && !isMobile) {
    return (
      <div
        className="h-dvh w-0 shrink-0 overflow-hidden transition-[width] duration-150 ease-out"
        data-testid="artifact"
      />
    );
  }

  if (!artifact.isVisible) {
    return null;
  }

  const consoleEntries = metadata?.outputs ?? [];
  const editorContent =
    selectedMissionFileContent ??
    (isCurrentVersion
      ? artifact.content
      : getDocumentContentById(currentVersionIndex));
  const consoleError =
    consoleEntries
      .filter((o: { status: string }) => o.status === "failed")
      .flatMap((o: { contents: { type: string; value: string }[] }) =>
        o.contents.filter((c) => c.type === "text").map((c) => c.value)
      )
      .join("\n") || undefined;

  const artifactPanel = (
    <>
      <div
        className="idealy-preview-surface relative min-h-0 flex-1 overflow-hidden text-sidebar-foreground"
        data-slot="artifact-content"
        onScroll={handleArtifactScroll}
        ref={artifactContentRef}
      >
        {activeView === "preview" && artifact.kind === "code" ? (
          <div
            className="flex h-full min-h-0 flex-col overflow-hidden bg-transparent"
            key={previewKey}
          >
            <div className="relative flex min-h-0 flex-1 items-stretch justify-center overflow-hidden bg-transparent">
              <div
                className={`relative h-full min-h-0 w-full overflow-hidden bg-background transition-all ${viewport === "mobile" ? "max-w-[390px] rounded-2xl border border-border/70 shadow-2xl" : viewport === "tablet" ? "max-w-[820px] rounded-xl border border-border/60 shadow-xl" : "max-w-none"}`}
              >
                <iframe
                  className="block size-full min-h-0 border-0"
                  ref={previewIframeRef}
                  srcDoc={previewHtmlForFrameWithPath}
                  title="Generated application preview"
                />
                {/* The chat column now owns the live progress panel; keep the preview visible. */}
              </div>
              <VisualInspectorBar
                inspectedElement={inspectedElement}
                isActive={isInspectorActive && activeView === "preview"}
                onClose={() => {
                  setIsInspectorActive(false);
                  setInspectedElement(null);
                  previewIframeRef.current?.contentWindow?.postMessage(
                    { enabled: false, type: "idealy:set-inspector-mode" },
                    "*"
                  );
                  window.dispatchEvent(
                    new CustomEvent("idealy:inspector-closed")
                  );
                }}
              />
            </div>
          </div>
        ) : activeView === "console" ? (
          <div className="flex h-full min-h-0 flex-col bg-sidebar font-mono text-xs text-sidebar-foreground">
            <div className="flex shrink-0 items-center justify-between border-b border-sidebar-border/60 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-sidebar-foreground">
                <TerminalSquare className="size-4 text-sky-300" /> Developer
                tools
              </div>
              {(() => {
                const squadStatus =
                  typeof metadata?.missionSquadStatus === "string"
                    ? (metadata.missionSquadStatus as string)
                    : undefined;
                const fileStatus =
                  typeof metadata?.missionFileStatus === "string"
                    ? (metadata.missionFileStatus as string)
                    : undefined;
                const hasError = !!consoleError || squadStatus === "needs-fix";
                const isBuilding =
                  squadStatus === "building" ||
                  fileStatus === "file_started" ||
                  fileStatus === "file_content";
                const isReviewing =
                  fileStatus === "file_saved" ||
                  fileStatus === "file_validated";
                const isCorrecting = squadStatus === "auto_correction_started";
                let badgeText = "Ready";
                let badgeClass =
                  "border-emerald-400/20 bg-emerald-400/10 text-emerald-300";
                if (hasError) {
                  badgeText = "Error";
                  badgeClass =
                    "border-rose-400/20 bg-rose-400/10 text-rose-300";
                } else if (isCorrecting) {
                  badgeText = "Correcting";
                  badgeClass =
                    "border-amber-400/20 bg-amber-400/10 text-amber-300";
                } else if (isReviewing) {
                  badgeText = "Reviewing";
                  badgeClass =
                    "border-violet-400/20 bg-violet-400/10 text-violet-300";
                } else if (isBuilding) {
                  badgeText = "Building";
                  badgeClass = "border-sky-400/20 bg-sky-400/10 text-sky-300";
                }
                return (
                  <span
                    aria-live="polite"
                    className={`rounded-full border px-2 py-1 text-[10px] ${badgeClass}`}
                  >
                    {badgeText}
                  </span>
                );
              })()}
            </div>
            <div className="flex shrink-0 items-center gap-1 border-b border-sidebar-border/50 px-3 py-2">
              {(["console", "network", "build"] as const).map((tab) => (
                <button
                  className={`rounded-md px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors ${consoleTab === tab ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"}`}
                  key={tab}
                  onClick={() => setConsoleTab(tab)}
                  type="button"
                >
                  {tab}
                </button>
              ))}
              <button
                className="ml-auto rounded-md px-2.5 py-1.5 text-[10px] text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
                onClick={() => setMetadata({ outputs: [] })}
                type="button"
              >
                Clear
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-4">
              {consoleTab === "network" ? (
                <div className="space-y-2 text-muted-foreground">
                  <p className="rounded-md border border-sidebar-border/40 bg-background/20 px-3 py-2 text-[11px] leading-5">
                    Le preview est isolé dans un document local. Les requêtes
                    réseau du runtime apparaîtront ici lorsqu&apos;elles seront
                    disponibles.
                  </p>
                </div>
              ) : consoleTab === "build" ? (
                (() => {
                  const squadStatus =
                    typeof metadata?.missionSquadStatus === "string"
                      ? (metadata.missionSquadStatus as string)
                      : undefined;
                  const fileStatus =
                    typeof metadata?.missionFileStatus === "string"
                      ? (metadata.missionFileStatus as string)
                      : undefined;
                  const fileCount = latestMissionFiles.length;
                  const hasPlan =
                    !!metadata?.missionPlan ||
                    [
                      "planned",
                      "building",
                      "reviewing",
                      "ready",
                      "needs-fix",
                      "auto_correction_started",
                    ].includes(squadStatus ?? "");
                  const hasBuilderStarted =
                    fileCount > 0 ||
                    [
                      "file_started",
                      "file_content",
                      "file_saved",
                      "file_validated",
                    ].includes(fileStatus ?? "");
                  const buildReport =
                    metadata?.missionBuildVerification &&
                    typeof metadata.missionBuildVerification === "object"
                      ? (metadata.missionBuildVerification as {
                          status?: string;
                          stdout?: string;
                          stderr?: string;
                          error?: string;
                          durationMs?: number;
                        })
                      : null;
                  const isComplete = squadStatus === "ready";
                  const isFailed = squadStatus === "needs-fix";
                  type Phase = {
                    iconType: "check" | "chevron" | "cross";
                    text: string;
                  };
                  const phases: Phase[] = [
                    ...(hasPlan
                      ? [
                          {
                            iconType: "check" as const,
                            text: "Plan de mission enregistré",
                          },
                        ]
                      : []),
                    ...(hasBuilderStarted
                      ? [
                          {
                            iconType:
                              fileStatus === "file_saved" ||
                              fileStatus === "file_validated" ||
                              fileCount > 0
                                ? ("check" as const)
                                : ("chevron" as const),
                            text: `${fileCount} fichier${fileCount === 1 ? "" : "s"} réellement reçu${fileCount === 1 ? "" : "s"}`,
                          },
                        ]
                      : []),
                    ...(squadStatus === "reviewing"
                      ? [
                          {
                            iconType: "chevron" as const,
                            text: "Reviewer — validation structurelle",
                          },
                        ]
                      : []),
                    ...(squadStatus === "auto_correction_started"
                      ? [
                          {
                            iconType: "chevron" as const,
                            text: "Correction automatique en cours",
                          },
                        ]
                      : []),
                    ...(buildReport
                      ? [
                          {
                            iconType:
                              buildReport.status === "passed"
                                ? ("check" as const)
                                : ("cross" as const),
                            text:
                              buildReport.status === "passed"
                                ? `Compilation réelle réussie${typeof buildReport.durationMs === "number" ? ` · ${(buildReport.durationMs / 1000).toFixed(1)} s` : ""}`
                                : "Compilation réelle échouée",
                          },
                        ]
                      : []),
                    ...(isComplete && !buildReport
                      ? [
                          {
                            iconType: "check" as const,
                            text: "Mission marquée comme terminée par le backend",
                          },
                        ]
                      : []),
                    ...(isFailed && !buildReport
                      ? [
                          {
                            iconType: "cross" as const,
                            text: "Le backend demande une correction",
                          },
                        ]
                      : []),
                    ...(!hasPlan && !hasBuilderStarted && !buildReport
                      ? [
                          {
                            iconType: "chevron" as const,
                            text: "En attente des premiers événements de mission…",
                          },
                        ]
                      : []),
                  ];
                  const logs = [
                    buildReport?.stdout,
                    buildReport?.stderr,
                    buildReport?.error,
                  ].filter(
                    (value): value is string =>
                      typeof value === "string" && value.trim().length > 0
                  );
                  return (
                    <div className="space-y-3 text-[11px] text-muted-foreground">
                      <div className="space-y-2">
                        {phases.map((phase, i) => (
                          <p className="flex items-center gap-1.5" key={i}>
                            {phase.iconType === "check" ? (
                              <Check
                                className="size-3.5 shrink-0 text-emerald-400"
                                strokeWidth={1.5}
                              />
                            ) : phase.iconType === "cross" ? (
                              <X
                                className="size-3.5 shrink-0 text-rose-400"
                                strokeWidth={1.5}
                              />
                            ) : (
                              <ChevronRight
                                className="size-3.5 shrink-0 text-sky-400"
                                strokeWidth={1.5}
                              />
                            )}
                            <span>{phase.text}</span>
                          </p>
                        ))}
                      </div>
                      {logs.length > 0 ? (
                        <div className="border-t border-sidebar-border/50 pt-3">
                          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            Sortie réelle du build
                          </p>
                          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-background/50 p-3 font-mono text-[10px] leading-5 text-sidebar-foreground/80">
                            {logs.join("\n\n")}
                          </pre>
                        </div>
                      ) : null}
                    </div>
                  );
                })()
              ) : consoleEntries.length > 0 ? (
                <div className="space-y-2">
                  {consoleEntries.map(
                    (entry: {
                      id: string;
                      status: string;
                      contents: { type: string; value: string }[];
                    }) => (
                      <div
                        className="rounded-md border border-sidebar-border/50 bg-background/20 px-3 py-2"
                        key={entry.id}
                      >
                        <div className="mb-1 flex items-center gap-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                          <span
                            className={
                              entry.status === "failed"
                                ? "text-red-300"
                                : "text-emerald-300"
                            }
                          >
                            {entry.status}
                          </span>
                          <span>runtime</span>
                        </div>
                        {entry.contents.length > 0 ? (
                          entry.contents.map((content, index) => (
                            <p
                              className="whitespace-pre-wrap text-sidebar-foreground/80"
                              key={`${entry.id}-${index}`}
                            >
                              {content.value}
                            </p>
                          ))
                        ) : (
                          <p className="text-muted-foreground">
                            No output yet.
                          </p>
                        )}
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center text-muted-foreground">
                  <TerminalSquare className="mb-3 size-6 text-sky-300/70" />
                  <p className="text-sm font-medium text-sidebar-foreground">
                    No console output yet
                  </p>
                  <p className="mt-1 max-w-xs text-[11px] leading-5">
                    Runtime logs, network events and build messages will appear
                    here as the preview runs.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : activeView === "database" ? (
          <DatabaseInspector
            isDemoMode={isDemoMode}
            metadata={metadata}
            missionFiles={missionFiles}
            missionId={missionId}
          />
        ) : (
          <div className="flex h-full min-h-0 overflow-hidden">
            <aside className="hidden w-44 shrink-0 overflow-y-auto border-r border-sidebar-border/60 bg-sidebar/70 p-2 sm:block overscroll-contain">
              <div className="mb-2.5 flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <span>Fichiers</span>
                <Folder className="size-3.5" />
              </div>
              <div className="space-y-0.5 text-xs">
                {latestMissionFiles.length > 0 ? (
                  latestMissionFiles.map((file) => {
                    const isActive = file.path === selectedMissionFilePath;
                    const isJson = file.path.endsWith(".json");
                    const fileColor =
                      file.status === "error"
                        ? "text-red-300"
                        : file.status === "writing"
                          ? "text-amber-300"
                          : "text-sky-300";
                    return (
                      <button
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors text-xs ${isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"}`}
                        key={`${file.path}:${file.version}`}
                        onClick={() => setSelectedMissionFilePath(file.path)}
                        type="button"
                      >
                        {isJson ? (
                          <FileJson
                            className={`size-3.5 shrink-0 ${fileColor}`}
                          />
                        ) : (
                          <FileCode2
                            className={`size-3.5 shrink-0 ${fileColor}`}
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
                          {file.path}
                        </span>
                        <span
                          aria-label={`Statut : ${missionFileStatusLabel(file.status)}`}
                          className="shrink-0 text-[8px] uppercase tracking-[0.08em] opacity-75 font-semibold"
                          title={missionFileStatusLabel(file.status)}
                        >
                          {missionFileStatusLabel(file.status)}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="rounded-md border border-dashed border-sidebar-border/70 px-2.5 py-3 text-[11px] leading-5 text-muted-foreground">
                    Les fichiers créés s'afficheront ici en direct.
                  </div>
                )}
              </div>
            </aside>
            <div className="min-w-0 flex-1 overflow-auto h-full overscroll-contain">
              <artifactDefinition.content
                content={editorContent}
                currentVersionIndex={currentVersionIndex}
                getDocumentContentById={getDocumentContentById}
                isCurrentVersion={isCurrentVersion}
                isInline={false}
                isLoading={isDocumentsFetching && !artifact.content}
                metadata={metadata}
                mode={mode}
                onSaveContent={saveContent}
                setMetadata={setMetadata}
                status={artifact.status}
                suggestions={[]}
                title={artifact.title}
              />
            </div>
          </div>
        )}
      </div>
      <AnimatePresence>
        {!isCurrentVersion && (
          <VersionFooter
            chatId={_chatId}
            currentVersionIndex={currentVersionIndex}
            documents={documents}
            handleVersionChange={handleVersionChange}
            mode={mode}
            setMode={setMode}
          />
        )}
      </AnimatePresence>
    </>
  );

  if (isMobile) {
    return (
      <motion.div
        animate={{
          borderRadius: 0,
          height: windowHeight,
          opacity: 1,
          width: "100dvw",
          x: 0,
          y: 0,
        }}
        className="fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-sidebar text-sidebar-foreground"
        data-testid="artifact"
        exit={{ opacity: 0, scale: 0.95 }}
        initial={{
          borderRadius: 50,
          height: artifact.boundingBox.height,
          opacity: 1,
          width: artifact.boundingBox.width,
          x: artifact.boundingBox.left,
          y: artifact.boundingBox.top,
        }}
        transition={{ damping: 30, stiffness: 300, type: "spring" }}
      >
        {artifactPanel}
      </motion.div>
    );
  }

  return (
    <div
      className={`${isExpanded ? "fixed inset-x-0 bottom-0 top-12 z-20 w-full border-l-0" : "min-w-0 flex-1 border-l"} idealy-preview-surface flex h-full shrink-0 flex-col overflow-hidden border-sidebar-border text-sidebar-foreground transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] md:h-dvh`}
      data-testid="artifact"
    >
      {artifactPanel}
    </div>
  );
}

export const Artifact = memo(PureArtifact, (prevProps, nextProps) => {
  if (prevProps.status !== nextProps.status) {
    return false;
  }
  if (!equal(prevProps.votes, nextProps.votes)) {
    return false;
  }
  if (prevProps.input !== nextProps.input) {
    return false;
  }
  if (prevProps.messages.length !== nextProps.messages.length) {
    return false;
  }
  if (prevProps.selectedVisibilityType !== nextProps.selectedVisibilityType) {
    return false;
  }

  return true;
});
