import {
  Check,
  ChevronDown,
  Code2,
  Database,
  Download,
  ExternalLink,
  Globe,
  History,
  Laptop,
  Menu,
  Pencil,
  RefreshCw,
  Share2,
  SquarePen,
  Smartphone,
  Tablet,
  Upload,
} from "lucide-react";
import type React from "react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";
import {
  StudioMobileSurfaceContext,
  StudioViewportContext,
  type StudioTab,
} from "./studio-layout";

type DeviceViewport = "desktop" | "tablet" | "mobile";

interface StudioTopBarProps {
  activeRoute?: string;
  activeTab: StudioTab;
  canPublish?: boolean;
  /** For preview: currently selected device viewport */
  device?: DeviceViewport;
  /** Whether an artifact (non-code) is active — hides Studio tabs */
  isArtifactActive?: boolean;
  isDesktopView?: boolean;
  onDeviceChange?: (d: DeviceViewport) => void;
  /** For preview: open in new tab */
  onOpenExternal?: () => void;
  onPublish?: () => void;
  /** For preview: refresh callback */
  onRefresh?: () => void;
  onRouteChange?: (path: string) => void;
  onShare?: () => void;
  onTabChange: (tab: StudioTab) => void;
  /** Version history toggle */
  onToggleHistory?: () => void;
  /** Right pane width — to collapse button labels */
  rightPaneWidth?: number;
  /** Available routes for preview route selector */
  routes?: Array<{ label: string; path: string }>;
}

export const StudioTopBar: React.FC<StudioTopBarProps> = ({
  activeTab,
  canPublish = true,
  onTabChange,
  device = "desktop",
  onDeviceChange,
  onRefresh,
  onOpenExternal,
  onPublish,
  onShare,
  routes = [],
  activeRoute = "/",
  onRouteChange,
  onToggleHistory,
  rightPaneWidth = 800,
  isDesktopView = true,
  isArtifactActive = false,
}) => {
  const viewportMode = useContext(StudioViewportContext);
  const mobileSurface = useContext(StudioMobileSurfaceContext);
  const showDeviceControls = isDesktopView && viewportMode === "desktop";
  const { t, ti } = useTranslation();
  const {
    activeConversation,
    createConversation,
    renameConversation,
    setIsMobileDrawerOpen,
    openConfirmModal,
    deleteConversation,
    exportConversation,
  } = useApp();

  const tabs = useMemo<
    Array<{ id: StudioTab; label: string; icon: React.ReactNode }>
  >(
    () => [
      {
        icon: <Globe className="h-3.5 w-3.5" />,
        id: "preview",
        label: t("studio.preview"),
      },
      {
        icon: <Code2 className="h-3.5 w-3.5" />,
        id: "code",
        label: t("studio.code"),
      },
      {
        icon: <Database className="h-3.5 w-3.5" />,
        id: "database",
        label: t("studio.database"),
      },
      {
        icon: null,
        id: "more",
        label: t("studio.more"),
      },
    ],
    [t]
  );

  const devices = useMemo<
    Array<{
      id: DeviceViewport;
      label: string;
      icon: React.ReactNode;
    }>
  >(
    () => [
      {
        icon: <Laptop className="h-3.5 w-3.5" />,
        id: "desktop",
        label: t("studio.responsiveDesktop"),
      },
      {
        icon: <Tablet className="h-3.5 w-3.5" />,
        id: "tablet",
        label: t("studio.responsiveTablet"),
      },
      {
        icon: <Smartphone className="h-3.5 w-3.5" />,
        id: "mobile",
        label: t("studio.responsiveMobile"),
      },
    ],
    [t]
  );

  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [routeMenuOpen, setRouteMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [copiedShare, setCopiedShare] = useState(false);

  const projectMenuRef = useRef<HTMLDivElement>(null);
  const routeMenuRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [headerWidth, setHeaderWidth] = useState(() =>
    typeof window === "undefined"
      ? rightPaneWidth
      : Math.min(window.innerWidth, rightPaneWidth)
  );

  const compact = viewportMode === "compact" || headerWidth < 680;
  const ultraCompact = headerWidth < 520;
  const isCompactChat = viewportMode === "compact" && mobileSurface === "chat";
  const showWorkspaceChrome = mobileSurface !== "chat" && !isArtifactActive;

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => setHeaderWidth(header.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  // Close menus on outside click
  useEffect(() => {
    if (!projectMenuOpen && !routeMenuOpen) {
      return;
    }
    const handler = (e: MouseEvent) => {
      if (
        projectMenuOpen &&
        projectMenuRef.current &&
        !projectMenuRef.current.contains(e.target as Node)
      ) {
        setProjectMenuOpen(false);
      }
      if (
        routeMenuOpen &&
        routeMenuRef.current &&
        !routeMenuRef.current.contains(e.target as Node)
      ) {
        setRouteMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [projectMenuOpen, routeMenuOpen]);

  const startRename = () => {
    setRenameValue(activeConversation?.title || "");
    setRenaming(true);
    setProjectMenuOpen(false);
    requestAnimationFrame(() => renameInputRef.current?.select());
  };

  const commitRename = () => {
    if (activeConversation && renameValue.trim()) {
      renameConversation(activeConversation.id, renameValue.trim());
    }
    setRenaming(false);
  };

  const handleShareClick = async () => {
    if (onShare) {
      onShare();
      return;
    }
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2000);
      }
    } catch {
      // Fallback
    }
  };

  return (
    <header
      ref={headerRef}
      className="studio-top-bar flex h-11 shrink-0 items-center justify-between gap-1 border-b border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-base)]/95 px-2 sm:px-3 backdrop-blur-md"
    >
      {/* Left: Project title + Dropdown Menu */}
      <div
        className="flex items-center gap-1.5 min-w-0 shrink-0 relative"
        ref={projectMenuRef}
      >
        {isCompactChat && (
          <button
            aria-label="Ouvrir le menu de navigation"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)] focus-ring"
            onClick={() => setIsMobileDrawerOpen(true)}
            type="button"
          >
            <Menu aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
        {renaming ? (
          <input
            className="h-7 w-44 rounded-lg border border-[var(--idealy-teal-petrol)] bg-[var(--dsw-alias-bg-layer-2)] px-2 text-xs font-medium text-[var(--dsw-alias-label-primary)] outline-none"
            onBlur={commitRename}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitRename();
              }
              if (e.key === "Escape") {
                setRenaming(false);
              }
            }}
            ref={renameInputRef}
            value={renameValue}
          />
        ) : (
          <button
            className={`group flex min-w-0 items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors truncate ${ultraCompact && !isCompactChat ? "max-w-[24vw]" : "max-w-[min(170px,36vw)] sm:max-w-[min(210px,38vw)]"}`}
            onClick={() => setProjectMenuOpen((o) => !o)}
            title={activeConversation?.title || "Projet Idealy"}
            type="button"
          >
            <span className="truncate">
              {activeConversation?.title || "Idealy Project"}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--dsw-alias-label-tertiary)] group-hover:text-[var(--dsw-alias-label-primary)] transition-colors" />
          </button>
        )}

        {projectMenuOpen && (
          <div className="absolute top-10 left-0 z-50 w-52 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-1.5 shadow-2xl backdrop-blur-xl animate-scale-in">
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
              onClick={startRename}
              type="button"
            >
              <Pencil className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
              <span>{t("sidebar.rename")}</span>
            </button>
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
              onClick={() => {
                setProjectMenuOpen(false);
                if (activeConversation) {
                  exportConversation(activeConversation.id);
                }
              }}
              type="button"
            >
              <Download className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
              <span>{t("studio.exportZip")}</span>
            </button>
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
              onClick={() => {
                setProjectMenuOpen(false);
                onToggleHistory?.();
              }}
              type="button"
            >
              <History className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
              <span>{t("studio.history")}</span>
            </button>
            <div className="my-1 h-px bg-[var(--dsw-alias-border-l1)]" />
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-500/10 transition-colors"
              onClick={() => {
                setProjectMenuOpen(false);
                if (activeConversation) {
                  openConfirmModal({
                    confirmLabel: t("sidebar.delete"),
                    isDestructive: true,
                    message: ti("studio.deleteConfirm", {
                      title: activeConversation.title,
                    }),
                    onConfirm: () => deleteConversation(activeConversation.id),
                    title: t("studio.deleteProject"),
                  });
                }
              }}
              type="button"
            >
              <span>{t("sidebar.delete")}</span>
            </button>
          </div>
        )}
      </div>

      {/* Right-anchored Studio Workspace Tabs & Actions (never drifts over Chat) */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 ml-auto shrink-0">
        {showWorkspaceChrome && (
          <nav
            aria-label="Mode Studio"
            className="flex items-center rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-0.5 shadow-2xs"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              const showLabel = !tab.icon || active;
              return (
                <button
                  aria-label={tab.label}
                  aria-selected={active}
                  className={`inline-flex items-center gap-1.5 rounded-lg py-1 text-xs font-semibold transition-all duration-150 ${
                    showLabel ? "px-2.5 sm:px-3" : "px-2"
                  } ${
                    active
                      ? "bg-[var(--dsw-alias-bg-base)] text-[var(--dsw-alias-label-primary)] shadow-xs"
                      : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)]"
                  }`}
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  role="tab"
                  title={tab.label}
                  type="button"
                >
                  {tab.icon}
                  {showLabel && <span>{tab.label}</span>}
                </button>
              );
            })}
          </nav>
        )}

        {/* Contextual workspace actions */}
        <div className="flex items-center gap-1 shrink-0">
          {isCompactChat && (
            <button
              aria-label={t("sidebar.newChat")}
              className="grid h-8 w-8 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)] focus-ring"
              onClick={() => createConversation()}
              title={t("sidebar.newChat")}
              type="button"
            >
              <SquarePen aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
          {showWorkspaceChrome && (
            <>
              {activeTab === "preview" && (
                <>
                  {/* Device viewport toggle: SHOWN ONLY ON DESKTOP VIEWPORTS */}
                  {showDeviceControls && !compact && (
                    <div className="flex items-center rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-0.5 shadow-2xs">
                      {devices.map((d) => (
                        <button
                          aria-label={d.label}
                          className={`grid h-6 w-6 place-items-center rounded-md transition-colors ${
                            device === d.id
                              ? "bg-[var(--dsw-alias-bg-base)] text-[var(--dsw-alias-label-primary)] shadow-xs"
                              : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)]"
                          }`}
                          key={d.id}
                          onClick={() => onDeviceChange?.(d.id)}
                          title={d.label}
                          type="button"
                        >
                          {d.icon}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Route selector dropdown */}
                  {routes.length > 1 && (
                    <div className="relative" ref={routeMenuRef}>
                      <button
                        aria-label={t("studio.chooseRoute")}
                        className={`flex items-center gap-1 rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] py-1 text-[11px] text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors ${ultraCompact ? "px-1.5" : "px-2"}`}
                        onClick={() => setRouteMenuOpen((o) => !o)}
                        title={activeRoute}
                        type="button"
                      >
                        <span
                          className={
                            ultraCompact ? "sr-only" : "max-w-[70px] truncate"
                          }
                        >
                          {activeRoute}
                        </span>
                        <ChevronDown className="h-3 w-3" />
                      </button>
                      {routeMenuOpen && (
                        <div className="absolute right-0 top-full z-50 mt-1 max-h-60 w-48 overflow-y-auto rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-1 shadow-2xl backdrop-blur-xl animate-scale-in">
                          {routes.map((r) => (
                            <button
                              className={`flex w-full items-center px-2.5 py-1 text-[11px] rounded-lg transition-colors ${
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

                  {/* Refresh */}
                  <button
                    aria-label={t("studio.refresh")}
                    className="grid h-7 w-7 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
                    onClick={onRefresh}
                    title={t("studio.refresh")}
                    type="button"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>

                  {/* Open in external tab */}
                  {!ultraCompact && (
                    <button
                      aria-label={t("studio.openExternal")}
                      className="grid h-7 w-7 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
                      onClick={onOpenExternal}
                      title={t("studio.openExternal")}
                      type="button"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              )}

              {/* Share Button */}
              {!compact && (
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-2.5 py-1 text-xs font-medium text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
                  onClick={handleShareClick}
                  title={t("common.share")}
                  type="button"
                >
                  {copiedShare ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Share2 className="h-3 w-3" />
                  )}
                  {!compact && (
                    <span>
                      {copiedShare ? t("common.copied") : t("common.share")}
                    </span>
                  )}
                </button>
              )}

              {/* Publish Button */}
              <button
                aria-label={t("common.publish")}
                className={`inline-flex h-7 items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] ${compact ? "w-7" : "px-3"} py-1 text-xs font-semibold text-white transition-all shadow-xs ${
                  canPublish
                    ? "hover:opacity-95 active:scale-95"
                    : "opacity-40 cursor-not-allowed"
                }`}
                disabled={!canPublish}
                onClick={() => {
                  if (canPublish) {
                    onPublish?.();
                  }
                }}
                title={
                  canPublish
                    ? t("common.publish")
                    : "Générez ou ouvrez une application avant de publier"
                }
                type="button"
              >
                {compact ? (
                  <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <span>{t("common.publish")}</span>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
