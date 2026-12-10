import type React from "react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useApp } from "../../context/AppContext";
import {
  getConversationWorkspaceFiles,
  getPreviewRoutes,
} from "../../services/conversationWorkspace";
import { persistMissionFileEdit } from "../../services/missionFilePersistence";
import { compileWorkspacePreview } from "../../services/previewCompiler";
import { preparePreviewRuntimeFiles } from "../../services/previewRuntimeFiles";
import type { ProjectRuntimeState } from "../../services/projectRuntime";
import {
  buildAutoRepairPrompt,
  buildRuntimeFailureSignal,
  type RuntimeFailureSignal,
} from "../../services/runtimeDiagnostics";
import type { MissionWorkspaceFile } from "../../types";
import { Composer } from "../chat/Composer";
import { MessageList } from "../chat/MessageList";
import { Header } from "../layout/Header";
import { ClarifyingQuestionsCard } from "./clarifying-questions-card";
import { CodePane } from "./code-pane";
import { DatabasePane } from "./database-pane";
import { MorePane } from "./more-pane";
import { PreviewPane } from "./preview-pane";
import { StudioLayout, type StudioTab } from "./studio-layout";
import { StudioTopBar } from "./studio-top-bar";
import { VersionHistoryDrawer } from "./version-history-drawer";

const MissionWorkspaceModal = lazy(() =>
  import("../chat/MissionWorkspace").then((module) => ({
    default: module.MissionWorkspace,
  }))
);
const ArtifactViewer = lazy(() =>
  import("../viewer/ArtifactViewer").then((module) => ({
    default: module.ArtifactViewer,
  }))
);

type DeviceViewport = "desktop" | "tablet" | "mobile";

const MAX_AUTO_REPAIR_ATTEMPTS = 2;

function normalizeWorkspacePath(path: string): string {
  return path.replaceAll("\\", "/").replace(/^\/+/, "");
}

function buildWorkspaceSnapshot(files: readonly MissionWorkspaceFile[]): {
  filesMap: Map<string, string>;
  packageJson: string;
} {
  const filesMap = new Map<string, string>();
  let packageJson = "";
  for (const file of files) {
    const normalized = normalizeWorkspacePath(file.path);
    filesMap.set(normalized, file.content);
    if (normalized === "package.json") {
      packageJson = file.content;
    }
  }
  return { filesMap, packageJson };
}

export const StudioWorkspace: React.FC = () => {
  const {
    activeMessages,
    activeConversation,
    artifacts,
    activeArtifact,
    closeArtifact,
    generationStatus,
    sendMessage,
    updateMissionFile,
    updateArtifactContent,
  } = useApp();

  const conversationId = activeConversation?.id ?? null;

  const [activeTab, setActiveTab] = useState<StudioTab>("preview");
  const [device, setDevice] = useState<DeviceViewport>("desktop");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [activeRoute, setActiveRoute] = useState("/");

  // Runtime state for preview (Single Owner across tabs and viewer)
  const [runtimeState, setRuntimeState] =
    useState<ProjectRuntimeState>("stopped");
  const [runtimeUrl, setRuntimeUrl] = useState("");
  const [runtimeError, setRuntimeError] = useState("");
  const [runtimeOutput, setRuntimeOutput] = useState("");
  const [autoRepairInFlight, setAutoRepairInFlight] = useState(false);
  const [verificationNonce, setVerificationNonce] = useState(0);
  const runtimeModuleRef = useRef<
    typeof import("../../services/projectRuntime") | null
  >(null);
  const previewGenerationRef = useRef(0);
  const userStoppedRef = useRef(false);
  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  const syncedFilesRef = useRef<Map<string, string>>(new Map());
  const syncedPackageJsonRef = useRef("");
  const wasGeneratingRef = useRef(false);
  const pendingAutoRepairRef = useRef(false);
  const autoRepairAttemptsRef = useRef(0);
  const lastRepairedDigestRef = useRef("");
  const needsTypecheckRef = useRef(false);
  const typecheckInFlightRef = useRef(false);
  const previewErrorTimerRef = useRef<number | null>(null);
  const pendingRuntimeErrorsRef = useRef<string[]>([]);
  const lastFailedSignalRef = useRef<RuntimeFailureSignal | null>(null);

  // Full conversation workspace files from both mission snapshots and artifacts
  const workspaceFiles = useMemo<MissionWorkspaceFile[]>(
    () =>
      getConversationWorkspaceFiles(activeMessages, artifacts, conversationId),
    [activeMessages, artifacts, conversationId]
  );

  const isProjectGenerationStreaming =
    generationStatus === "receiving" &&
    activeMessages.some(
      (message) =>
        message.role === "assistant" && message.mission?.status === "building"
    );

  // Extract available routes dynamically
  const routes = useMemo(
    () => getPreviewRoutes(workspaceFiles),
    [workspaceFiles]
  );

  // A local source document is shown only when it can render on its own.
  // Framework projects use the actual project runtime below.
  const compiledResult = useMemo(
    () =>
      compileWorkspacePreview({
        activePath: activeRoute,
        files: workspaceFiles,
        isStreaming: isProjectGenerationStreaming,
      }),
    [workspaceFiles, isProjectGenerationStreaming, activeRoute]
  );

  const missionId = useMemo<string | null>(() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      const msg = activeMessages[i];
      if (msg.mission?.id) {
        return msg.mission.id;
      }
    }
    return null;
  }, [activeMessages]);

  const missionEvents = useMemo(() => {
    const events: Array<{
      agent?: string;
      created_at?: string;
      event_type?: string;
      id?: string;
      path?: string | null;
      summary?: string;
    }> = [];

    for (const message of activeMessages) {
      for (const fileEvent of message.fileEvents ?? []) {
        events.push({
          event_type: fileEvent.eventType,
          id: `${fileEvent.missionId}:${fileEvent.sequence}`,
          path: fileEvent.path ?? fileEvent.file?.path ?? null,
        });
      }

      for (const turn of message.run?.turns ?? []) {
        events.push({
          agent: turn.agentId,
          created_at: new Date(turn.startedAt).toISOString(),
          event_type: `agent_${turn.state}`,
          id: `${message.id}:${turn.agentId}:${turn.startedAt}`,
          summary: (turn.content || turn.reasoning)
            .replace(/\s+/g, " ")
            .slice(0, 180),
        });
        for (const [index, artifact] of (turn.artifacts ?? []).entries()) {
          events.push({
            agent: turn.agentId,
            created_at: new Date(turn.endedAt ?? turn.startedAt).toISOString(),
            event_type: "file_generated",
            id: `${message.id}:${turn.agentId}:artifact:${index}`,
            path: artifact.path,
          });
        }
      }
    }
    return events.slice(-60);
  }, [activeMessages]);

  const hasProjectManifest = workspaceFiles.some(
    (f) => f.path.replace(/\\/g, "/").replace(/^\/+/, "") === "package.json"
  );
  const hasTsConfig = workspaceFiles.some(
    (f) => f.path.replace(/\\/g, "/").replace(/^\/+/, "") === "tsconfig.json"
  );
  const isGenerating =
    generationStatus === "sending" ||
    generationStatus === "receiving" ||
    isProjectGenerationStreaming;

  // Listen for custom event to switch workspace tab
  useEffect(() => {
    const handleSwitchTab = (e: Event) => {
      const customEvent = e as CustomEvent<{ tab: StudioTab }>;
      if (customEvent.detail?.tab) {
        setActiveTab(customEvent.detail.tab);
        // If an artifact was open, return to studio tabs
        if (activeArtifact) {
          closeArtifact();
        }
      }
    };
    window.addEventListener("idealy:switch-workspace-tab", handleSwitchTab);
    return () =>
      window.removeEventListener(
        "idealy:switch-workspace-tab",
        handleSwitchTab
      );
  }, [activeArtifact, closeArtifact]);

  // Start dev server via single runtime controller
  const startPreview = useCallback(async () => {
    if (!hasProjectManifest || workspaceFiles.length === 0) {
      return;
    }
    userStoppedRef.current = false;
    setRuntimeError("");
    setRuntimeOutput("");
    setRuntimeUrl("");
    setRuntimeState("booting");
    const generation = ++previewGenerationRef.current;
    try {
      const runtime = await import("../../services/projectRuntime");
      runtimeModuleRef.current = runtime;
      if (generation !== previewGenerationRef.current) {
        runtime.stopProjectPreview();
        return;
      }
      // Inject preview bridge for element inspection
      const snapshot = buildWorkspaceSnapshot(workspaceFiles);
      syncedFilesRef.current = snapshot.filesMap;
      syncedPackageJsonRef.current = snapshot.packageJson;
      needsTypecheckRef.current = true;
      const preparedFiles = preparePreviewRuntimeFiles(workspaceFiles).files;
      const runtimeMissionId = missionId ?? conversationId;
      if (!runtimeMissionId) {
        throw new Error(
          "A conversation is required to start a project preview."
        );
      }
      const url = await runtime.startProjectPreview(
        preparedFiles,
        {
          onOutput: (text) =>
            setRuntimeOutput((c) => (c + text).slice(-18_000)),
          onState: setRuntimeState,
        },
        runtimeMissionId
      );
      setRuntimeUrl(url);
    } catch (cause) {
      if (generation !== previewGenerationRef.current) {
        return;
      }
      setRuntimeState("error");
      setRuntimeError(
        cause instanceof Error ? cause.message : "Preview could not start."
      );
    }
  }, [conversationId, hasProjectManifest, missionId, workspaceFiles]);

  // Reset per-conversation verification state on conversation switch
  useEffect(() => {
    userStoppedRef.current = false;
    autoRepairAttemptsRef.current = 0;
    lastRepairedDigestRef.current = "";
    needsTypecheckRef.current = false;
    typecheckInFlightRef.current = false;
    pendingAutoRepairRef.current = false;
    lastFailedSignalRef.current = null;
    pendingRuntimeErrorsRef.current = [];
    syncedFilesRef.current = new Map();
    syncedPackageJsonRef.current = "";
    setAutoRepairInFlight(false);
    if (previewErrorTimerRef.current !== null) {
      window.clearTimeout(previewErrorTimerRef.current);
      previewErrorTimerRef.current = null;
    }
  }, [conversationId]);

  const attemptAutoRepair = useCallback(
    (signal: RuntimeFailureSignal | null, forceManual = false): boolean => {
      if (!signal || isGenerating || pendingAutoRepairRef.current) {
        return false;
      }
      if (
        !forceManual &&
        (autoRepairAttemptsRef.current >= MAX_AUTO_REPAIR_ATTEMPTS ||
          lastRepairedDigestRef.current === signal.digest)
      ) {
        return false;
      }

      lastFailedSignalRef.current = signal;
      lastRepairedDigestRef.current = signal.digest;
      autoRepairAttemptsRef.current += 1;
      pendingAutoRepairRef.current = true;
      setAutoRepairInFlight(true);
      void sendMessageRef.current(
        buildAutoRepairPrompt(
          signal,
          autoRepairAttemptsRef.current,
          MAX_AUTO_REPAIR_ATTEMPTS
        )
      );
      return true;
    },
    [isGenerating]
  );

  // Pre-warm WebContainer early while files stream so runtime boots faster
  useEffect(() => {
    if (!isProjectGenerationStreaming && !hasProjectManifest) {
      return;
    }
    void import("../../services/projectRuntime")
      .then((runtime) => runtime.warmProjectRuntime())
      .catch(() => {});
  }, [isProjectGenerationStreaming, hasProjectManifest]);

  // Track user-initiated generation completion vs auto-repair turns
  useEffect(() => {
    if (isGenerating) {
      wasGeneratingRef.current = true;
      return;
    }
    if (!wasGeneratingRef.current) {
      return;
    }
    wasGeneratingRef.current = false;
    userStoppedRef.current = false;
    if (!pendingAutoRepairRef.current) {
      autoRepairAttemptsRef.current = 0;
      lastRepairedDigestRef.current = "";
      lastFailedSignalRef.current = null;
    }
    pendingAutoRepairRef.current = false;
    setAutoRepairInFlight(false);
    needsTypecheckRef.current = true;
    setVerificationNonce((n) => n + 1);
  }, [isGenerating]);

  // Sync finished workspace changes into WebContainer (auto-start, hot-update, or restart after repair)
  useEffect(() => {
    if (isGenerating || !hasProjectManifest || workspaceFiles.length === 0) {
      return;
    }

    const { filesMap, packageJson } = buildWorkspaceSnapshot(workspaceFiles);

    if (runtimeState === "stopped" && !runtimeUrl) {
      if (!userStoppedRef.current) {
        void startPreview();
      }
      return;
    }

    const changedPaths: string[] = [];
    for (const [path, content] of filesMap.entries()) {
      if (syncedFilesRef.current.get(path) !== content) {
        changedPaths.push(path);
      }
    }

    if (changedPaths.length === 0) {
      return;
    }

    if (
      runtimeState === "error" ||
      packageJson !== syncedPackageJsonRef.current
    ) {
      void startPreview();
      return;
    }

    if (runtimeState !== "ready") {
      return;
    }

    syncedFilesRef.current = filesMap;
    syncedPackageJsonRef.current = packageJson;
    let cancelled = false;

    void (async () => {
      try {
        const runtime = await import("../../services/projectRuntime");
        for (const path of changedPaths) {
          if (cancelled) {
            return;
          }
          const nextContent = filesMap.get(path);
          if (typeof nextContent === "string") {
            await runtime.updateProjectPreviewFile(path, nextContent);
          }
        }
        if (!cancelled) {
          needsTypecheckRef.current = true;
          setVerificationNonce((n) => n + 1);
        }
      } catch {
        // Hot-update failure is caught by next preview refresh or verification
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isGenerating,
    hasProjectManifest,
    workspaceFiles,
    runtimeState,
    runtimeUrl,
    startPreview,
  ]);

  // Bounded final execution check: run TypeScript typecheck once WebContainer dev server is ready
  useEffect(() => {
    if (
      isGenerating ||
      runtimeState !== "ready" ||
      !hasProjectManifest ||
      !needsTypecheckRef.current ||
      typecheckInFlightRef.current
    ) {
      return;
    }

    needsTypecheckRef.current = false;
    if (!hasTsConfig) {
      return;
    }

    typecheckInFlightRef.current = true;
    let cancelled = false;

    void (async () => {
      try {
        const runtime = await import("../../services/projectRuntime");
        const result = await runtime.executeProjectCommand({
          kind: "tsc-noemit",
        });
        if (cancelled) {
          return;
        }
        if (result.output.trim()) {
          setRuntimeOutput((prev) =>
            `${prev}\n$ npx tsc --noEmit\n${result.output}`.slice(-18_000)
          );
        }
        if (result.exitCode !== 0) {
          const signal = buildRuntimeFailureSignal("typecheck", [
            result.output,
          ]);
          attemptAutoRepair(signal);
        }
      } catch {
        // Ignore transient WebContainer shutdown during verification
      } finally {
        typecheckInFlightRef.current = false;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isGenerating,
    runtimeState,
    hasProjectManifest,
    hasTsConfig,
    verificationNonce,
    attemptAutoRepair,
  ]);

  // Bounded self-repair when WebContainer install or dev server exits with error
  useEffect(() => {
    if (
      isGenerating ||
      runtimeState !== "error" ||
      !hasProjectManifest ||
      (!runtimeError && !runtimeOutput)
    ) {
      return;
    }
    const signal = buildRuntimeFailureSignal("startup", [
      runtimeError,
      runtimeOutput,
    ]);
    attemptAutoRepair(signal);
  }, [
    isGenerating,
    runtimeState,
    hasProjectManifest,
    runtimeError,
    runtimeOutput,
    attemptAutoRepair,
  ]);

  const handleRuntimePreviewError = useCallback(
    (message: string) => {
      if (isGenerating || runtimeState !== "ready") {
        return;
      }
      pendingRuntimeErrorsRef.current.push(message);
      if (previewErrorTimerRef.current !== null) {
        window.clearTimeout(previewErrorTimerRef.current);
      }
      previewErrorTimerRef.current = window.setTimeout(() => {
        previewErrorTimerRef.current = null;
        const collected = pendingRuntimeErrorsRef.current.splice(0);
        const signal = buildRuntimeFailureSignal("runtime", collected);
        attemptAutoRepair(signal);
      }, 1400);
    },
    [isGenerating, runtimeState, attemptAutoRepair]
  );

  const handleManualAutoFix = useCallback(() => {
    const signal =
      lastFailedSignalRef.current ??
      buildRuntimeFailureSignal("startup", [runtimeError, runtimeOutput]);
    attemptAutoRepair(signal, true);
  }, [runtimeError, runtimeOutput, attemptAutoRepair]);

  const stopPreview = useCallback(() => {
    userStoppedRef.current = true;
    previewGenerationRef.current += 1;
    runtimeModuleRef.current?.stopProjectPreview();
    setRuntimeUrl("");
    setRuntimeState("stopped");
  }, []);

  const refreshPreview = useCallback(() => {
    window.dispatchEvent(new Event("idealy:refresh-preview"));
  }, []);

  const openExternal = useCallback(() => {
    if (runtimeUrl) {
      const fullUrl = `${runtimeUrl.replace(/\/$/, "")}${activeRoute === "/" ? "" : activeRoute}`;
      window.open(fullUrl, "_blank", "noopener,noreferrer");
    }
  }, [runtimeUrl, activeRoute]);

  const downloadProject = useCallback(async () => {
    if (workspaceFiles.length === 0) {
      return;
    }
    const { downloadZip } = await import("../../utils/zip");
    downloadZip(
      workspaceFiles.map((f) => ({ content: f.content, path: f.path })),
      `${activeConversation?.title || "idealy-project"}.zip`
    );
  }, [workspaceFiles, activeConversation]);

  // Real Save handler for Code Editor: updates canonical files + backend + WebContainer live files
  const handleSaveFile = useCallback(
    async (path: string, content: string) => {
      // Persist mission-backed files first. A running preview is not evidence
      // that the canonical workspace accepted the edit.
      let savedFile: MissionWorkspaceFile | null = null;
      if (missionId) {
        savedFile = await persistMissionFileEdit(
          fetch,
          missionId,
          path,
          content
        );
      }

      // Update the local mission snapshot only after canonical persistence succeeds.
      if (savedFile && conversationId && missionId) {
        updateMissionFile(conversationId, missionId, savedFile);
      }

      // Keep artifact-only projects working; for mission projects this mirrors
      // the canonical response into the existing local artifact cache.
      if (conversationId) {
        updateArtifactContent(conversationId, path, content);
      }

      // Hot-update the existing runtime after the canonical save.
      if (runtimeState === "ready") {
        try {
          const runtime = await import("../../services/projectRuntime");
          await runtime.updateProjectPreviewFile(path, content);
        } catch {
          // Persistence already succeeded; the next preview refresh will reload it.
        }
      }
    },
    [
      conversationId,
      missionId,
      runtimeState,
      updateArtifactContent,
      updateMissionFile,
    ]
  );

  const handleExecuteCommand = useCallback(
    async (
      command: import("../../services/runtime/types").AllowedCommand,
      options?: { onOutput?: (chunk: string) => void }
    ) => {
      if (runtimeState !== "ready") {
        throw new Error(
          "Start the project preview before running terminal commands."
        );
      }
      const runtime = await import("../../services/projectRuntime");
      return runtime.executeProjectCommand(command, options);
    },
    [runtimeState]
  );

  // Check if activeArtifact is a non-code document/media deliverable
  const isNonCodeArtifactActive = Boolean(
    activeArtifact && activeArtifact.type !== "code"
  );

  // Left Pane: Conversation and Collaboration
  const leftPane = (
    <div className="flex h-full flex-col overflow-hidden">
      <Header inStudio />
      <main
        className="flex-1 flex flex-col overflow-hidden relative"
        id="main-content"
      >
        <MessageList />
        <ClarifyingQuestionsCard />
        {activeMessages.length > 0 && <Composer />}
      </main>
    </div>
  );

  // Right Pane: Either dedicated Artifact Viewer OR tabbed Studio Workspace
  const rightPane =
    isNonCodeArtifactActive && activeArtifact ? (
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center bg-[var(--dsw-alias-bg-base)] text-xs text-[var(--dsw-alias-label-secondary)]">
            Opening document…
          </div>
        }
      >
        <ArtifactViewer artifact={activeArtifact} onClose={closeArtifact} />
      </Suspense>
    ) : (
      (() => {
        switch (activeTab) {
          case "preview":
            return (
              <PreviewPane
                activeRoute={activeRoute}
                autoFixing={autoRepairInFlight}
                compilationStatus={compiledResult.status}
                compiledHtml={compiledResult.html}
                device={device}
                hasProjectManifest={hasProjectManifest}
                onAutoFixError={handleManualAutoFix}
                onDeviceChange={setDevice}
                onOpenCode={() => setActiveTab("code")}
                onOpenExternal={openExternal}
                onRefresh={refreshPreview}
                onRouteChange={setActiveRoute}
                onRuntimePreviewError={handleRuntimePreviewError}
                onStartPreview={startPreview}
                onStopPreview={stopPreview}
                previewUrl={runtimeUrl}
                routes={routes}
                runtimeError={runtimeError}
                runtimeOutput={runtimeOutput}
                runtimeState={runtimeState}
              />
            );
          case "code":
            return (
              <CodePane
                files={workspaceFiles}
                isStreaming={isProjectGenerationStreaming}
                missionEvents={missionEvents}
                onDownloadProject={
                  workspaceFiles.length > 0 ? downloadProject : undefined
                }
                onExecuteCommand={
                  runtimeState === "ready" ? handleExecuteCommand : undefined
                }
                onSaveFile={handleSaveFile}
                terminalOutput={runtimeOutput}
              />
            );
          case "database":
            return <DatabasePane missionId={missionId} />;
          case "more":
            return <MorePane onPublish={() => setPublishOpen(true)} />;
          default:
            return null;
        }
      })()
    );

  const topBar = (
    <StudioTopBar
      activeRoute={activeRoute}
      activeTab={activeTab}
      canPublish={workspaceFiles.length > 0 && !isProjectGenerationStreaming}
      device={device}
      isArtifactActive={isNonCodeArtifactActive}
      onDeviceChange={setDevice}
      onOpenExternal={openExternal}
      onPublish={() => setPublishOpen(true)}
      onRefresh={refreshPreview}
      onRouteChange={setActiveRoute}
      onTabChange={setActiveTab}
      onToggleHistory={() => setHistoryOpen(true)}
      routes={routes}
    />
  );

  return (
    <>
      <StudioLayout
        focusWorkspace={isNonCodeArtifactActive}
        leftPane={leftPane}
        rightPane={rightPane}
        rightPaneHidden={false}
        topBar={topBar}
      />
      <VersionHistoryDrawer
        isOpen={historyOpen}
        missionId={missionId ?? ""}
        onClose={() => setHistoryOpen(false)}
      />
      {publishOpen && (
        <Suspense fallback={null}>
          <MissionWorkspaceModal
            initialFiles={workspaceFiles}
            missionId={missionId ?? ""}
            onClose={() => setPublishOpen(false)}
            projectName={activeConversation?.title || "Project"}
          />
        </Suspense>
      )}
    </>
  );
};
