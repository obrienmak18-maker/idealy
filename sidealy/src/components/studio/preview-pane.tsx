import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Code2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  Laptop,
  Loader2,
  MessageSquare,
  MousePointer2,
  Pencil,
  Play,
  Redo2,
  RefreshCw,
  Send,
  Smartphone,
  Square,
  Tablet,
  Type,
  Undo2,
  Wrench,
  X,
} from "lucide-react";
import type React from "react";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppContext } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";
import type { PreviewCompilationStatus } from "../../services/previewCompiler";
import { StudioViewportContext } from "./studio-layout";

function stripAnsi(raw: string): string {
  // Remove CSI/OSC ANSI escape sequences and normalize spinner carriage returns
  return raw
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, "")
    .replace(/[^\n]*\r(?!\n)/g, "")
    .trim();
}

type DeviceViewport = "desktop" | "tablet" | "mobile";

const DEVICE_DIMENSIONS: Record<
  DeviceViewport,
  { width: string; maxWidth?: string }
> = {
  desktop: { width: "100%" },
  mobile: { maxWidth: "390px", width: "390px" },
  tablet: { maxWidth: "768px", width: "768px" },
};

interface InspectedElement {
  classes: string;
  dimensions: { height: number; width: number };
  selector: string;
  tag: string;
  text: string;
}

interface PreviewPaneProps {
  activeRoute?: string;
  autoFixing?: boolean;
  compilationStatus?: PreviewCompilationStatus;
  compiledHtml?: string;
  device?: DeviceViewport;
  hasProjectManifest?: boolean;
  isDesktopView?: boolean;
  onAutoFixError?: () => void;
  onDeviceChange?: (d: DeviceViewport) => void;
  onOpenExternal?: () => void;
  onOpenCode?: () => void;
  onRefresh?: () => void;
  onRouteChange?: (path: string) => void;
  onRuntimePreviewError?: (message: string) => void;
  onStartPreview?: () => void;
  onStopPreview?: () => void;
  previewUrl: string;
  routes?: Array<{ label: string; path: string }>;
  runtimeError?: string;
  runtimeOutput?: string;
  runtimeState: string;
}

export const PreviewPane: React.FC<PreviewPaneProps> = ({
  compiledHtml,
  compilationStatus = "empty",
  previewUrl,
  runtimeState,
  device = "desktop",
  onDeviceChange,
  onStartPreview,
  onStopPreview,
  onRefresh,
  onOpenExternal,
  onOpenCode,
  onAutoFixError,
  onRuntimePreviewError,
  autoFixing = false,
  hasProjectManifest = false,
  runtimeOutput = "",
  runtimeError = "",
  routes = [],
  activeRoute = "/",
  onRouteChange,
  isDesktopView = true,
}) => {
  const { t } = useTranslation();
  const viewportMode = useContext(StudioViewportContext);
  const compactWorkspace = viewportMode === "compact";
  const showDeviceSimulator = isDesktopView && !compactWorkspace;
  const appContext = useContext(AppContext);
  const setDraft = appContext?.setDraft;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const onRuntimePreviewErrorRef = useRef(onRuntimePreviewError);
  onRuntimePreviewErrorRef.current = onRuntimePreviewError;
  const [iframeKey, setIframeKey] = useState(0);
  const runtimeBusy = ["booting", "installing", "starting"].includes(
    runtimeState
  );

  // Floating Design Palette State
  const [designTool, setDesignTool] = useState<
    "select" | "text" | "draw" | "comment" | null
  >(null);
  const [paletteMinimized, setPaletteMinimized] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [designFeedback, setDesignFeedback] = useState<string | null>(null);

  // Inspector & Visual comment mode
  const [inspectedElement, setInspectedElement] =
    useState<InspectedElement | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [routeMenuOpen, setRouteMenuOpen] = useState(false);
  const routeMenuRef = useRef<HTMLDivElement>(null);

  // Calculate authenticated target origin from previewUrl
  const targetOrigin = useMemo(() => {
    if (!previewUrl || previewUrl === "about:blank") return null;
    try {
      const parsed = new URL(
        previewUrl,
        typeof window !== "undefined"
          ? window.location.origin
          : "http://localhost:3000"
      );
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
      return null;
    } catch {
      return null;
    }
  }, [previewUrl]);

  // Securely transmit messages ONLY to the validated target origin
  const sendDesignMessage = useCallback(
    (message: {
      type: string;
      mode?: string | null;
      [key: string]: unknown;
    }) => {
      if (!iframeRef.current?.contentWindow || !targetOrigin) {
        return;
      }
      iframeRef.current.contentWindow.postMessage(message, targetOrigin);
    },
    [targetOrigin]
  );

  // Reset palette state on preview URL change
  useEffect(() => {
    setDesignTool(null);
    setCanUndo(false);
    setCanRedo(false);
    setDesignFeedback(null);
  }, [previewUrl]);

  // Handle outside click for route picker
  useEffect(() => {
    if (!routeMenuOpen) return;
    const handleClose = (e: MouseEvent) => {
      if (
        routeMenuRef.current &&
        !routeMenuRef.current.contains(e.target as Node)
      ) {
        setRouteMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClose);
    return () => document.removeEventListener("mousedown", handleClose);
  }, [routeMenuOpen]);

  // Strict inbound message validator: verifies event.source, targetOrigin, and payload structure
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // 1. Strict source check: must come directly from our iframe's contentWindow
      if (
        !iframeRef.current ||
        event.source !== iframeRef.current.contentWindow
      ) {
        return;
      }

      // 2. Strict origin check: must match the target preview origin exactly
      if (!targetOrigin || event.origin !== targetOrigin) {
        return;
      }

      // 3. Structured payload validation
      const data = event.data;
      if (!data || typeof data !== "object") {
        return;
      }

      const type = (data as { type?: unknown }).type;
      if (typeof type !== "string") {
        return;
      }

      // Handle Idealy Design Protocol & preview bridge events
      if (type === "IDEALY_DESIGN_HISTORY_CHANGE") {
        if (typeof data.canUndo === "boolean") setCanUndo(data.canUndo);
        if (typeof data.canRedo === "boolean") setCanRedo(data.canRedo);
      } else if (
        type === "IDEALY_DESIGN_ELEMENT_SELECTED" ||
        type === "idealy:preview-element"
      ) {
        const tagName = data.tagName || data.tag || data.selector || "élément";
        setDesignFeedback(
          `Élément sélectionné : <${String(tagName).toLowerCase()}>`
        );
        setInspectedElement({
          classes: typeof data.classes === "string" ? data.classes : "",
          dimensions: {
            height: Number(data.dimensions?.height) || 0,
            width: Number(data.dimensions?.width) || 0,
          },
          selector:
            typeof data.selector === "string" ? data.selector : "élément",
          tag: typeof tagName === "string" ? tagName : "element",
          text: typeof data.text === "string" ? data.text : "",
        });
      } else if (type === "IDEALY_DESIGN_TEXT_EDITED") {
        setDesignFeedback("Texte modifié avec succès");
        setCanUndo(true);
      } else if (type === "IDEALY_DESIGN_ANNOTATION_SAVED") {
        setDesignFeedback("Annotation enregistrée");
        setCanUndo(true);
      } else if (type === "IDEALY_DESIGN_COMMENT_ADDED") {
        setDesignFeedback("Commentaire ajouté");
        setCanUndo(true);
      } else if (type === "idealy:preview-error") {
        if (
          data.level === "error" &&
          typeof data.message === "string" &&
          data.message.trim()
        ) {
          onRuntimePreviewErrorRef.current?.(data.message.trim());
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [targetOrigin]);

  const selectDesignTool = (tool: "select" | "text" | "draw" | "comment") => {
    const nextTool = designTool === tool ? null : tool;
    setDesignTool(nextTool);
    sendDesignMessage({
      mode: nextTool,
      type: "IDEALY_SET_DESIGN_MODE",
    });
  };

  const handleUndo = () => {
    sendDesignMessage({ type: "IDEALY_DESIGN_UNDO" });
  };

  const handleRedo = () => {
    sendDesignMessage({ type: "IDEALY_DESIGN_REDO" });
  };

  const inspectorMode =
    designTool === "select"
      ? "select"
      : designTool === "comment"
        ? "comment"
        : "off";

  const setInspectorMode = (mode: "off" | "select" | "comment") => {
    if (mode === "off") {
      setDesignTool(null);
      sendDesignMessage({ mode: null, type: "IDEALY_SET_DESIGN_MODE" });
      if (targetOrigin && iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage(
          { mode: "off", type: "idealy:preview-mode" },
          targetOrigin
        );
      }
    } else {
      selectDesignTool(mode);
    }
  };

  const handleApplyInspectorComment = () => {
    if (!inspectedElement) return;
    const comment = commentDraft.trim();
    const promptContext = [
      "Dans l'application prévisualisée, modifie cet élément :",
      `- Élément : <${inspectedElement.tag}>`,
      `- Sélecteur : ${inspectedElement.selector}`,
      inspectedElement.text
        ? `- Texte actuel : "${inspectedElement.text}"`
        : "",
      comment ? `- Modification souhaitée : ${comment}` : "",
      "Instruction : ",
    ]
      .filter(Boolean)
      .join("\n");

    setDraft?.(promptContext);
    setInspectedElement(null);
    setCommentDraft("");
    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLTextAreaElement>("[data-composer-input]")
        ?.focus();
    });
  };

  const handleRefresh = () => {
    setIframeKey((k) => k + 1);
    onRefresh?.();
  };

  const dims = showDeviceSimulator
    ? DEVICE_DIMENSIONS[device]
    : { width: "100%" };

  // This state reflects the actual chat stream. It intentionally has no
  // fabricated build stages or percentage because no build has run yet.
  if (!previewUrl && compilationStatus === "building" && !runtimeBusy) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[var(--dsw-alias-bg-base)] p-6 text-center">
        <div className="relative grid h-14 w-14 place-items-center rounded-2xl border border-[var(--idealy-teal-petrol)]/20 bg-[var(--idealy-teal-bg)]/20">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--idealy-teal-petrol)]" />
          <span className="absolute inset-0 animate-ping rounded-2xl border border-[var(--idealy-teal-petrol)]/20" />
        </div>
        <div className="max-w-sm">
          <h3 className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
            {t("studio.previewBuildingTitle")}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dsw-alias-label-secondary)]">
            {t("studio.previewBuildingDesc")}
          </p>
        </div>
      </div>
    );
  }

  // Eliminate flash of "runtime required" when a Vite/React manifest exists and is about to auto-boot
  if (
    !previewUrl &&
    compilationStatus === "unsupported" &&
    !runtimeBusy &&
    runtimeState !== "error" &&
    !hasProjectManifest
  ) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--dsw-alias-bg-base)] p-6 text-center">
        <div className="grid h-12 w-12 place-items-center rounded-2xl border border-amber-500/20 bg-amber-500/10 text-amber-400">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="max-w-md">
          <h3 className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
            {t("studio.previewRuntimeRequired")}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dsw-alias-label-secondary)]">
            {hasProjectManifest
              ? t("studio.previewRuntimeDesc")
              : t("studio.previewRuntimeDescNoManifest")}
          </p>
        </div>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          {hasProjectManifest && (
            <button
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--idealy-teal-petrol)] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
              onClick={onStartPreview}
              type="button"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{t("studio.startProjectPreview")}</span>
            </button>
          )}
          <button
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--dsw-alias-border-l1)] px-4 py-2 text-xs font-medium text-[var(--dsw-alias-label-primary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
            onClick={onOpenCode}
            type="button"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>{t("studio.openProjectCode")}</span>
          </button>
        </div>
      </div>
    );
  }

  // Empty state — no preview available
  if (
    !previewUrl &&
    !compiledHtml &&
    !runtimeBusy &&
    runtimeState !== "error"
  ) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center bg-[var(--dsw-alias-bg-base)]">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l1)] shadow-xs">
          <Eye className="h-6 w-6 text-[var(--dsw-alias-label-tertiary)]" />
        </div>
        <div className="max-w-xs">
          <h3 className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
            {t("studio.noPreview")}
          </h3>
          <p className="mt-1 text-xs text-[var(--dsw-alias-label-secondary)] leading-relaxed">
            {t("studio.noPreviewDesc")}
          </p>
        </div>
        {hasProjectManifest && (
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 active:scale-95 transition-all shadow-xs"
            onClick={onStartPreview}
            type="button"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{t("studio.startPreview")}</span>
          </button>
        )}
      </div>
    );
  }

  // Loading / building state (progressive multi-step launch instead of plain white cube + harsh stop)
  if (
    runtimeBusy ||
    (!previewUrl &&
      hasProjectManifest &&
      compilationStatus === "unsupported" &&
      runtimeState === "stopped")
  ) {
    const progressPct =
      runtimeState === "starting"
        ? 86
        : runtimeState === "installing"
          ? 58
          : runtimeState === "booting"
            ? 28
            : 14;
    const stateLabel =
      runtimeState === "starting"
        ? t("studio.startingDevServer")
        : runtimeState === "installing"
          ? t("studio.installingDeps")
          : t("studio.bootingRuntime");
    const cleanLogs = runtimeOutput
      ? stripAnsi(runtimeOutput).slice(-2500)
      : "";

    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-5 p-6 text-center bg-[var(--dsw-alias-bg-base)]">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)]/80 p-5 shadow-[0_12px_36px_rgba(0,0,0,0.16)] backdrop-blur-md space-y-4">
          <div className="flex items-center gap-3 text-left">
            <div className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--idealy-teal-petrol)]/30 bg-[var(--idealy-teal-petrol)]/10">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--idealy-teal-petrol)]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--dsw-alias-label-primary)] truncate">
                {stateLabel}
              </p>
              <p className="text-[11px] text-[var(--dsw-alias-label-secondary)] truncate">
                {runtimeState === "installing"
                  ? "Installation des dépendances et montage…"
                  : runtimeState === "starting"
                    ? "Démarrage du serveur de prévisualisation…"
                    : "Préparation de l’environnement sécurisé…"}
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-[var(--idealy-teal-petrol)]">
              {progressPct}%
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--dsw-alias-bg-layer-2)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {cleanLogs && (
            <details className="text-left group">
              <summary className="cursor-pointer select-none text-[11px] font-medium text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)] transition-colors">
                Journaux du runtime
              </summary>
              <pre className="mt-2 max-h-32 w-full overflow-auto rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[#0d1117] p-2.5 text-[10px] text-[#9da5b4] leading-relaxed font-mono">
                {cleanLogs}
              </pre>
            </details>
          )}

          {runtimeBusy && (
            <div className="flex justify-end pt-1">
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dsw-alias-border-l2)] px-2.5 py-1 text-[11px] font-medium text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
                onClick={onStopPreview}
                type="button"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                <span>{t("studio.stopPreview")}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Error state
  if (runtimeState === "error") {
    const mobileRuntimeUnavailable = /mobile|android|iphone|ipad/i.test(
      runtimeError
    );
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center bg-[var(--dsw-alias-bg-base)]">
        <div
          className={`grid h-12 w-12 place-items-center rounded-2xl border ${mobileRuntimeUnavailable ? "bg-[var(--idealy-teal-bg)]/20 text-[var(--idealy-teal-petrol)] border-[var(--idealy-teal-petrol)]/20" : "bg-rose-500/10 text-rose-500 border-rose-500/20"}`}
        >
          {mobileRuntimeUnavailable ? (
            <Smartphone className="h-5 w-5" />
          ) : (
            <AlertCircle className="h-5 w-5" />
          )}
        </div>
        <p
          className={`text-xs font-semibold ${mobileRuntimeUnavailable ? "text-[var(--dsw-alias-label-primary)]" : "text-rose-400"}`}
        >
          {mobileRuntimeUnavailable
            ? t("studio.mobilePreviewUnsupported")
            : t("studio.previewFailed")}
        </p>
        {runtimeError && (
          <p className="max-w-sm text-[11px] text-[var(--dsw-alias-label-secondary)] leading-relaxed">
            {runtimeError}
          </p>
        )}
        {mobileRuntimeUnavailable && (
          <p className="max-w-sm text-[11px] text-[var(--dsw-alias-label-tertiary)] leading-relaxed">
            {t("studio.mobilePreviewInfo")}
          </p>
        )}
        {mobileRuntimeUnavailable ? (
          <button
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--idealy-teal-petrol)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 transition-all"
            onClick={onOpenCode}
            type="button"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>{t("studio.openProjectCode")}</span>
          </button>
        ) : (
          hasProjectManifest && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--idealy-teal-petrol)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 active:scale-95 transition-all"
                onClick={onStartPreview}
                type="button"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{t("studio.retryPreview")}</span>
              </button>
              {onAutoFixError && (
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] px-4 py-2 text-xs font-medium text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-50 transition-all"
                  disabled={autoFixing}
                  onClick={onAutoFixError}
                  type="button"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>{t("studio.autoFixPreview")}</span>
                </button>
              )}
            </div>
          )
        )}
      </div>
    );
  }

  // Browser Toolbar Address
  const displayAddress = previewUrl
    ? `${previewUrl.replace(/\/$/, "")}${activeRoute === "/" ? "/" : activeRoute}`
    : "Standalone HTML preview";

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)]">
      {/* Bolt-inspired Browser Preview Toolbar */}
      <div
        className={`flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-3 text-xs ${compactWorkspace ? "justify-end" : ""}`}
      >
        {/* Navigation & Refresh */}
        {!compactWorkspace && (
          <div className="flex shrink-0 items-center gap-1">
            {previewUrl && (
              <button
                aria-label="Précédent"
                className="grid h-7 w-7 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                disabled
                type="button"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              aria-label="Suivant"
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
              disabled
              type="button"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              aria-label="Actualiser l'aperçu"
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
              onClick={handleRefresh}
              title="Actualiser"
              type="button"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Central Address Bar & Route Selector */}
        {!compactWorkspace && (
          <div className="flex-1 min-w-0 max-w-sm sm:max-w-md mx-2 flex items-center">
            <div className="flex h-7 w-full min-w-0 items-center rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] px-2.5 shadow-2xs font-mono text-[11px] text-[var(--dsw-alias-label-secondary)]">
              <span className="text-emerald-500 mr-1.5 font-bold shrink-0">
                •
              </span>
              <span className="truncate flex-1 min-w-0">{displayAddress}</span>

              {/* Route picker if multiple routes */}
              {routes.length > 1 && (
                <div className="relative ml-1.5" ref={routeMenuRef}>
                  <button
                    className="flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-[var(--dsw-alias-interactive-bg-hover)] text-[10px] text-[var(--dsw-alias-label-primary)] font-medium transition-colors"
                    onClick={() => setRouteMenuOpen(!routeMenuOpen)}
                    type="button"
                  >
                    <span>{activeRoute}</span>
                    <ChevronDown className="h-2.5 w-2.5" />
                  </button>
                  {routeMenuOpen && (
                    <div className="absolute right-0 top-full z-50 mt-1 max-h-56 w-44 overflow-y-auto rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-1 shadow-2xl backdrop-blur-xl animate-scale-in">
                      {routes.map((r) => (
                        <button
                          className={`flex w-full items-center px-2 py-1 text-[11px] rounded-lg transition-colors ${
                            r.path === activeRoute
                              ? "text-[var(--idealy-teal-petrol)] font-semibold bg-[var(--idealy-teal-bg)]/20"
                              : "text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                          }`}
                          key={r.path}
                          onClick={() => {
                            onRouteChange?.(r.path);
                            setRouteMenuOpen(false);
                          }}
                          type="button"
                        >
                          {r.label || r.path}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right Tools: Inspection mode, Device simulation on desktop, External link */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Visual Inspect Button */}
          {previewUrl && (
            <button
              aria-label="Inspecter un élément visuel"
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-all ${
                inspectorMode === "select"
                  ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
                  : "border border-[var(--dsw-alias-border-l1)] text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)]"
              }`}
              onClick={() =>
                setInspectorMode(inspectorMode === "select" ? "off" : "select")
              }
              title="Inspecter un élément du rendu"
              type="button"
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Inspecter</span>
            </button>
          )}

          {/* Device simulation (ONLY ON DESKTOP VIEWPORTS) */}
          {showDeviceSimulator && (
            <div className="hidden md:flex items-center rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] p-0.5">
              <button
                aria-label="Vue Bureau"
                className={`grid h-6 w-6 place-items-center rounded-md transition-colors ${
                  device === "desktop"
                    ? "bg-[var(--dsw-alias-bg-base)] text-[var(--dsw-alias-label-primary)] shadow-2xs"
                    : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)]"
                }`}
                onClick={() => onDeviceChange?.("desktop")}
                type="button"
              >
                <Laptop className="h-3.5 w-3.5" />
              </button>
              <button
                aria-label="Vue Tablette"
                className={`grid h-6 w-6 place-items-center rounded-md transition-colors ${
                  device === "tablet"
                    ? "bg-[var(--dsw-alias-bg-base)] text-[var(--dsw-alias-label-primary)] shadow-2xs"
                    : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)]"
                }`}
                onClick={() => onDeviceChange?.("tablet")}
                type="button"
              >
                <Tablet className="h-3.5 w-3.5" />
              </button>
              <button
                aria-label="Vue Mobile"
                className={`grid h-6 w-6 place-items-center rounded-md transition-colors ${
                  device === "mobile"
                    ? "bg-[var(--dsw-alias-bg-base)] text-[var(--dsw-alias-label-primary)] shadow-2xs"
                    : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)]"
                }`}
                onClick={() => onDeviceChange?.("mobile")}
                type="button"
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Open external tab */}
          <button
            aria-label="Ouvrir dans un nouvel onglet"
            className="grid h-7 w-7 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors disabled:pointer-events-none disabled:opacity-40"
            disabled={!onOpenExternal || !previewUrl}
            onClick={onOpenExternal}
            title="Ouvrir dans un nouvel onglet"
            type="button"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Preview Viewport Canvas */}
      <div
        className={`flex-1 overflow-auto flex items-start justify-center bg-[var(--dsw-alias-bg-base)] relative ${compactWorkspace ? "p-0" : "p-2 sm:p-3"}`}
      >
        <div
          className={`h-full bg-white overflow-hidden relative ${compactWorkspace ? "w-full" : "rounded-xl border border-[var(--dsw-alias-border-l1)] shadow-sm transition-all duration-200"}`}
          style={{
            maxWidth: compactWorkspace ? undefined : dims.maxWidth,
            width: compactWorkspace ? "100%" : dims.width,
          }}
        >
          <iframe
            allow={previewUrl ? "cross-origin-isolated" : undefined}
            className="h-full w-full bg-white border-0"
            key={iframeKey}
            ref={iframeRef}
            sandbox={
              previewUrl
                ? "allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
                : "allow-scripts allow-forms allow-popups allow-modals"
            }
            src={previewUrl || undefined}
            srcDoc={previewUrl ? undefined : compiledHtml}
            title="Aperçu interactif"
          />
        </div>

        {/* Floating Design Palette (Strictly operational visual tools with targetOrigin messaging) */}
        {previewUrl && (
          <>
            <div className="absolute top-4 right-4 z-20">
              {paletteMinimized ? (
                <button
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--dsw-alias-bg-layer-2)]/95 border border-[var(--dsw-alias-border-l2)] shadow-lg backdrop-blur-xl text-xs font-medium text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] transition-all animate-fade-in"
                  onClick={() => setPaletteMinimized(false)}
                  title="Agrandir la palette Design"
                  type="button"
                >
                  <ChevronUp className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
                  <span className="text-[11px] font-semibold">Design</span>
                </button>
              ) : (
                <div className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--dsw-alias-bg-layer-2)]/95 border border-[var(--dsw-alias-border-l2)] shadow-2xl backdrop-blur-xl animate-scale-in">
                  {/* Select Element */}
                  <button
                    className={`p-1.5 rounded-xl transition-all ${
                      designTool === "select"
                        ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
                        : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                    }`}
                    onClick={() => selectDesignTool("select")}
                    title="Sélectionner un élément (inspecter / style)"
                    type="button"
                  >
                    <MousePointer2 className="h-4 w-4" />
                  </button>

                  {/* Edit text inline */}
                  <button
                    className={`p-1.5 rounded-xl transition-all ${
                      designTool === "text"
                        ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
                        : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                    }`}
                    onClick={() => selectDesignTool("text")}
                    title="Édition de texte directe"
                    type="button"
                  >
                    <Type className="h-4 w-4" />
                  </button>

                  {/* Draw / Annotate */}
                  <button
                    className={`p-1.5 rounded-xl transition-all ${
                      designTool === "draw"
                        ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
                        : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                    }`}
                    onClick={() => selectDesignTool("draw")}
                    title="Dessiner / Annoter"
                    type="button"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  {/* Comment */}
                  <button
                    className={`p-1.5 rounded-xl transition-all ${
                      designTool === "comment"
                        ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
                        : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                    }`}
                    onClick={() => selectDesignTool("comment")}
                    title="Ajouter un commentaire"
                    type="button"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </button>

                  <div className="h-4 w-px bg-[var(--dsw-alias-border-l1)] mx-0.5" />

                  {/* Undo */}
                  <button
                    className="p-1.5 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-30 transition-all"
                    disabled={!canUndo}
                    onClick={handleUndo}
                    title="Annuler (Ctrl+Z)"
                    type="button"
                  >
                    <Undo2 className="h-4 w-4" />
                  </button>

                  {/* Redo */}
                  <button
                    className="p-1.5 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-30 transition-all"
                    disabled={!canRedo}
                    onClick={handleRedo}
                    title="Rétablir (Ctrl+Y)"
                    type="button"
                  >
                    <Redo2 className="h-4 w-4" />
                  </button>

                  <div className="h-4 w-px bg-[var(--dsw-alias-border-l1)] mx-0.5" />

                  {/* Minimize */}
                  <button
                    className="p-1.5 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-all"
                    onClick={() => setPaletteMinimized(true)}
                    title="Réduire la palette"
                    type="button"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Design feedback badge */}
            {designFeedback && (
              <div className="absolute top-14 right-4 z-20 rounded-xl bg-black/80 px-3 py-1.5 text-xs text-white backdrop-blur-md shadow-lg animate-fade-in border border-white/10">
                {designFeedback}
              </div>
            )}

            {/* Inspected Element Overlay Popover */}
            {inspectedElement && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-full max-w-md rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/95 p-3.5 shadow-2xl backdrop-blur-xl animate-scale-in">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--dsw-alias-border-l1)] pb-2 mb-2 text-xs">
                  <div className="flex items-center gap-1.5 font-mono text-[var(--idealy-teal-petrol)]">
                    <MousePointer2 className="h-3.5 w-3.5" />
                    <span className="font-semibold">
                      &lt;{inspectedElement.tag}&gt;
                    </span>
                    <span className="text-[var(--dsw-alias-label-tertiary)]">
                      {inspectedElement.selector}
                    </span>
                  </div>
                  <button
                    aria-label="Fermer l'inspection"
                    className="grid h-5 w-5 place-items-center rounded text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                    onClick={() => setInspectedElement(null)}
                    type="button"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="text-[11px] text-[var(--dsw-alias-label-secondary)] mb-2 truncate">
                  {inspectedElement.text ||
                    `${inspectedElement.dimensions.width} × ${inspectedElement.dimensions.height}px`}
                </p>

                <div className="flex items-center gap-1.5">
                  <input
                    aria-label="Demande de modification"
                    className="flex-1 h-8 rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-2.5 text-xs text-[var(--dsw-alias-label-primary)] placeholder:text-[var(--dsw-alias-label-caption)] focus:outline-none focus:border-[var(--idealy-teal-petrol)]"
                    onChange={(e) => setCommentDraft(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && handleApplyInspectorComment()
                    }
                    placeholder="Ex : Change la couleur de ce bouton en vert..."
                    type="text"
                    value={commentDraft}
                  />
                  <button
                    className="flex items-center gap-1 h-8 rounded-lg bg-[var(--idealy-teal-petrol)] px-3 text-xs font-semibold text-white hover:opacity-90 active:scale-95 transition-all shadow-xs"
                    onClick={handleApplyInspectorComment}
                    type="button"
                  >
                    <Send className="h-3 w-3" />
                    <span>Appliquer</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
