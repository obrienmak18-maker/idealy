import { createContext } from "react";
import type React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "../../services/i18n";

const STORAGE_KEY = "idealy_split_ratio";
const DEFAULT_RATIO = 0.42;
const MIN_LEFT_PX = 360;
const MIN_RIGHT_PX = 460;
const SINGLE_PANE_BREAKPOINT = 880;

export type StudioTab = "preview" | "code" | "database" | "more";
export const StudioViewportContext = createContext<"compact" | "desktop">("desktop");
export const StudioMobileSurfaceContext = createContext<"chat" | "workspace" | "desktop">("desktop");

interface StudioLayoutProps {
  leftPane: React.ReactNode;
  rightPane: React.ReactNode;
  /** If true, the right pane is completely hidden and the left pane takes full width */
  rightPaneHidden?: boolean;
  /** Replaces compact app/workspace chrome with the active document viewer. */
  focusWorkspace?: boolean;
  topBar: React.ReactNode;
}

export const StudioLayout: React.FC<StudioLayoutProps> = ({
  leftPane,
  rightPane,
  topBar,
  rightPaneHidden = false,
  focusWorkspace = false,
}) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const startXRef = useRef(0);
  const startRatioRef = useRef(DEFAULT_RATIO);

  const [mobileTab, setMobileTab] = useState<"chat" | "workspace">("chat");
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280
  );

  // Resolve the real workspace width before paint. The app rail and surrounding
  // chrome make viewport width an unreliable proxy for this split layout.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 0) {
        setContainerWidth(width);
      } else if (typeof window !== "undefined" && window.innerWidth > 0) {
        // Keep a usable fallback for non-layout test DOMs (e.g. jsdom).
        setContainerWidth(window.innerWidth);
      }
    };

    measure();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isSinglePane = containerWidth < SINGLE_PANE_BREAKPOINT;

  // Listen for open-workspace event (e.g. from ProjectSummaryCard or ArtifactCard)
  useEffect(() => {
    const handleOpenWorkspace = () => setMobileTab("workspace");
    window.addEventListener("idealy:open-workspace", handleOpenWorkspace);
    return () =>
      window.removeEventListener("idealy:open-workspace", handleOpenWorkspace);
  }, []);

  const [ratio, setRatio] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const val = Number.parseFloat(stored);
        if (Number.isFinite(val) && val >= 0.25 && val <= 0.75) {
          return val;
        }
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_RATIO;
  });

  // Persist ratio
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, ratio.toFixed(4));
    } catch {
      /* ignore */
    }
  }, [ratio]);

  const clampRatio = useCallback((raw: number): number => {
    const container = containerRef.current;
    if (!container) {
      return Math.max(0.25, Math.min(0.75, raw));
    }
    const totalWidth = containerWidth || container.offsetWidth;
    if (totalWidth <= 0) {
      return raw;
    }
    const minL = MIN_LEFT_PX / totalWidth;
    const maxL = 1 - MIN_RIGHT_PX / totalWidth;
    if (minL >= maxL) {
      return 0.5;
    }
    return Math.max(minL, Math.min(maxL, raw));
  }, [containerWidth]);

  // A saved split ratio may no longer fit after resizing the app or reopening
  // it on a narrower display. Keep both panes inside their minimum widths.
  useEffect(() => {
    if (containerWidth >= SINGLE_PANE_BREAKPOINT) {
      setRatio((current) => clampRatio(current));
    }
  }, [containerWidth, clampRatio]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      isDragging.current = true;
      startXRef.current = e.clientX;
      startRatioRef.current = ratio;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onPointerMove = (ev: PointerEvent) => {
        if (!isDragging.current || !containerRef.current) {
          return;
        }
        const dx = ev.clientX - startXRef.current;
        const totalWidth = containerRef.current.offsetWidth;
        if (totalWidth <= 0) {
          return;
        }
        const newRatio = startRatioRef.current + dx / totalWidth;
        setRatio(clampRatio(newRatio));
      };

      const onPointerUp = () => {
        isDragging.current = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    },
    [ratio, clampRatio]
  );

  // Keyboard resize (Ctrl+Shift+Arrow)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || !e.shiftKey) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setRatio((r) => clampRatio(r - 0.03));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setRatio((r) => clampRatio(r + 0.03));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clampRatio]);

  if (rightPaneHidden) {
    return (
      <StudioViewportContext.Provider value="compact">
        <StudioMobileSurfaceContext.Provider value="workspace">
          <div
            className="flex h-full w-full flex-col overflow-hidden"
            ref={containerRef}
          >
            {leftPane}
          </div>
        </StudioMobileSurfaceContext.Provider>
      </StudioViewportContext.Provider>
    );
  }

  if (isSinglePane && focusWorkspace) {
    return (
      <StudioViewportContext.Provider value="compact">
        <StudioMobileSurfaceContext.Provider value="workspace">
          <main className="h-full w-full overflow-hidden" id="main-content" ref={containerRef}>
            {rightPane}
          </main>
        </StudioMobileSurfaceContext.Provider>
      </StudioViewportContext.Provider>
    );
  }

  // Single Pane Mode (Mobile < 768px and Tablet Portrait < 880px)
  // Clean segmented toggle between Chat and Studio, NO fake phone frame, NO stacked desktop toolbars!
  if (isSinglePane) {
    return (
      <StudioViewportContext.Provider value="compact">
        <StudioMobileSurfaceContext.Provider value={mobileTab}>
          <div
            className="flex h-full w-full flex-col overflow-hidden"
            ref={containerRef}
          >
            {topBar}
          <div className="flex items-center justify-center py-2 px-3 bg-[var(--dsw-alias-bg-base)] border-b border-[var(--dsw-alias-border-l1)] shrink-0">
          <div
            aria-label={t("studio.mobileNavigation")}
            className="flex rounded-xl bg-[var(--dsw-alias-bg-layer-2)] p-0.5 border border-[var(--dsw-alias-border-l1)] shadow-2xs"
            role="group"
          >
            <button
              aria-pressed={mobileTab === "chat"}
              className={`min-h-11 min-w-20 px-4 py-2 text-sm font-semibold rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--idealy-teal-petrol)] ${
                mobileTab === "chat"
                  ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
                  : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)]"
              }`}
              onClick={() => setMobileTab("chat")}
              type="button"
            >
              {t("studio.chatView")}
            </button>
            <button
              aria-pressed={mobileTab === "workspace"}
              className={`min-h-11 min-w-20 px-4 py-2 text-sm font-semibold rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--idealy-teal-petrol)] ${
                mobileTab === "workspace"
                  ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
                  : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)]"
              }`}
              onClick={() => setMobileTab("workspace")}
              type="button"
            >
              {t("studio.studioView")}
            </button>
          </div>
          </div>
          <div className="flex-1 overflow-hidden">
            {mobileTab === "chat" ? (
              <div className="h-full w-full overflow-hidden">{leftPane}</div>
            ) : (
              <aside
                aria-label="Espace de prévisualisation et de création"
                className="h-full w-full overflow-hidden bg-[var(--dsw-alias-bg-layer-1)]"
              >
                {rightPane}
              </aside>
            )}
          </div>
          </div>
        </StudioMobileSurfaceContext.Provider>
      </StudioViewportContext.Provider>
    );
  }

  // Desktop Proportional Split (>= 880px)
  const leftPercent = `${(ratio * 100).toFixed(2)}%`;
  const rightPercent = `${((1 - ratio) * 100).toFixed(2)}%`;

  return (
    <StudioViewportContext.Provider value="desktop">
      <StudioMobileSurfaceContext.Provider value="desktop">
        <div
          className="flex h-full w-full flex-col overflow-hidden"
          ref={containerRef}
        >
          {/* Studio Top Bar */}
          {topBar}

      {/* Two-pane Split Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left pane — AI Collaboration / Chat */}
        <div
          className="flex h-full flex-col overflow-hidden"
          style={{ minWidth: MIN_LEFT_PX, width: leftPercent }}
        >
          {leftPane}
        </div>

        {/* Resizable Divider with Discoverable Hover & Drag Zone */}
        <div
          aria-label="Ajuster la taille des panneaux (Glisser ou Ctrl+Shift+Flèches)"
          aria-orientation="vertical"
          className="studio-divider group relative z-20 flex w-1 shrink-0 cursor-col-resize items-center justify-center touch-none select-none"
          onPointerDown={onPointerDown}
          role="separator"
          tabIndex={0}
        >
          {/* Visible divider hairline */}
          <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--dsw-alias-border-l1)] transition-colors group-hover:bg-[var(--idealy-teal-petrol)] group-active:bg-[var(--idealy-teal-petrol)]" />
          {/* Generous touch / grab target */}
          <div className="absolute inset-y-0 -left-2 -right-2" />
          {/* Subtle grip handle pill */}
          <div className="relative z-10 flex h-7 w-3 items-center justify-center rounded-full bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l2)] opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity shadow-xs">
            <div className="flex flex-col gap-0.5">
              <span className="block h-0.5 w-1 rounded-full bg-[var(--dsw-alias-label-tertiary)]" />
              <span className="block h-0.5 w-1 rounded-full bg-[var(--dsw-alias-label-tertiary)]" />
              <span className="block h-0.5 w-1 rounded-full bg-[var(--dsw-alias-label-tertiary)]" />
            </div>
          </div>
        </div>

        {/* Right pane — Studio Workspace (Preview, Code, Database, More) */}
        <div
          className="flex h-full flex-col overflow-hidden p-1.5 pl-0.5"
          style={{ minWidth: MIN_RIGHT_PX, width: rightPercent }}
        >
          <aside
            aria-label="Espace de prévisualisation et de création"
            className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] shadow-sm"
          >
            {rightPane}
          </aside>
        </div>
      </div>
        </div>
      </StudioMobileSurfaceContext.Provider>
    </StudioViewportContext.Provider>
  );
};
