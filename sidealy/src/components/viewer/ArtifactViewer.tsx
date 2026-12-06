import {
  ChevronLeft,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Presentation,
  X,
} from "lucide-react";
import type React from "react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import type { Artifact } from "../../types";

const ImageViewer = lazy(() =>
  import("./ImageViewer").then((module) => ({ default: module.ImageViewer }))
);
const MarkdownViewer = lazy(() =>
  import("./MarkdownViewer").then((module) => ({ default: module.MarkdownViewer }))
);
const PdfViewer = lazy(() =>
  import("./PdfViewer").then((module) => ({ default: module.PdfViewer }))
);
const SlideViewer = lazy(() =>
  import("./SlideViewer").then((module) => ({ default: module.SlideViewer }))
);
const SpreadsheetViewer = lazy(() =>
  import("./SpreadsheetViewer").then((module) => ({ default: module.SpreadsheetViewer }))
);
const VideoPlayer = lazy(() =>
  import("./VideoPlayer").then((module) => ({ default: module.VideoPlayer }))
);
const UnsupportedArtifactViewer = lazy(() =>
  import("./UnsupportedArtifactViewer").then((module) => ({
    default: module.UnsupportedArtifactViewer,
  }))
);

interface ArtifactViewerProps {
  artifact: Artifact;
  onClose: () => void;
}

export const ArtifactViewer: React.FC<ArtifactViewerProps> = ({
  artifact,
  onClose,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Keyboard shortcut: Escape closes the viewer or exits fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen, onClose]);

  // Determine artifact subtype
  const titleLower = artifact.title.toLowerCase();
  const isPdf = artifact.type === "pdf" || titleLower.endsWith(".pdf");
  const isHtml =
    artifact.type === "html" ||
    titleLower.endsWith(".html") ||
    titleLower.endsWith(".htm") ||
    artifact.mimeType === "text/html";
  const isImage =
    artifact.type === "image" ||
    /\.(png|jpe?g|svg|webp|gif)$/i.test(titleLower);
  const isVideo =
    artifact.type === "video" || /\.(mp4|webm|mov)$/i.test(titleLower);
  const isSlide =
    artifact.type === "presentation" ||
    /\.(ppt|pptx|slides|deck)$/i.test(titleLower) ||
    titleLower.includes("presentation") ||
    titleLower.includes("pitch");
  const isSpreadsheet =
    artifact.type === "spreadsheet" ||
    artifact.type === "table" ||
    /\.(csv|xlsx?)$/i.test(titleLower);
  const isWordDocument =
    /\.(doc|docx)$/i.test(titleLower) ||
    artifact.mimeType === "application/msword" ||
    artifact.mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const isBinarySpreadsheet =
    /\.(xlsx?)$/i.test(titleLower) ||
    artifact.mimeType === "application/vnd.ms-excel" ||
    artifact.mimeType ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  const handleDownload = useCallback(() => {
    if (artifact.url && !artifact.url.startsWith("blob:")) {
      const a = document.createElement("a");
      a.href = artifact.url;
      a.download = artifact.title;
      a.click();
      return;
    }
    const blob = new Blob([artifact.content], {
      type: artifact.mimeType || (isHtml ? "text/html;charset=utf-8" : "text/plain;charset=utf-8"),
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = artifact.title;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, [artifact, isHtml]);

  const handleOpenExternal = useCallback(() => {
    if (artifact.url) {
      window.open(artifact.url, "_blank", "noopener,noreferrer");
    } else {
      const blob = new Blob([artifact.content], {
        type: artifact.mimeType || (isHtml ? "text/html;charset=utf-8" : "text/plain;charset=utf-8"),
      });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  }, [artifact, isHtml]);

  const renderViewerBody = () => {
    if (isPdf) {
      return <PdfViewer artifact={artifact} />;
    }
    if (isHtml) {
      return (
        <iframe
          className="h-full w-full border-0 bg-white"
          loading="lazy"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts"
          srcDoc={artifact.content}
          title={artifact.title}
        />
      );
    }
    if (isImage) {
      return <ImageViewer artifact={artifact} onDownload={handleDownload} />;
    }
    if (isVideo) {
      return <VideoPlayer artifact={artifact} onDownload={handleDownload} />;
    }
    if (isSlide) {
      return <SlideViewer artifact={artifact} />;
    }
    if (isWordDocument) {
      return <UnsupportedArtifactViewer artifact={artifact} format="Word" />;
    }
    if (isBinarySpreadsheet) {
      return <UnsupportedArtifactViewer artifact={artifact} format="Excel" />;
    }
    if (isSpreadsheet) {
      return <SpreadsheetViewer artifact={artifact} />;
    }
    return <MarkdownViewer artifact={artifact} />;
  };

  const getBadge = () => {
    if (isHtml) {
      return {
        bg: "bg-orange-500/10 text-orange-400 border-orange-500/20",
        icon: <FileText className="h-3 w-3" />,
        label: "HTML",
      };
    }
    if (isPdf) {
      return {
        bg: "bg-red-500/10 text-red-500 border-red-500/20",
        icon: <FileText className="h-3 w-3" />,
        label: "PDF",
      };
    }
    if (isImage) {
      return {
        bg: "bg-pink-500/10 text-pink-500 border-pink-500/20",
        icon: <ImageIcon className="h-3 w-3" />,
        label: "Image",
      };
    }
    if (isVideo) {
      return {
        bg: "bg-amber-500/10 text-amber-500 border-amber-500/20",
        icon: <Film className="h-3 w-3" />,
        label: "Vidéo",
      };
    }
    if (isSlide) {
      return {
        bg: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
        icon: <Presentation className="h-3 w-3" />,
        label: "Slides",
      };
    }
    if (isWordDocument) {
      return {
        bg: "bg-blue-500/10 text-blue-400 border-blue-500/20",
        icon: <FileText className="h-3 w-3" />,
        label: "Word",
      };
    }
    if (isBinarySpreadsheet) {
      return {
        bg: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
        icon: <FileSpreadsheet className="h-3 w-3" />,
        label: "Excel",
      };
    }
    if (isSpreadsheet) {
      return {
        bg: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
        icon: <FileSpreadsheet className="h-3 w-3" />,
        label: "Tableur",
      };
    }
    return {
      bg: "bg-[var(--idealy-teal-bg)] text-[var(--idealy-teal-petrol)] border-[var(--idealy-teal-petrol)]/20",
      icon: <FileText className="h-3 w-3" />,
      label: "Document",
    };
  };

  const badge = getBadge();

  return (
    <div
      className={`flex flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)] text-[var(--dsw-alias-label-primary)] transition-all ${
        isFullscreen
          ? "fixed inset-0 z-50 bg-[#090b10]"
          : "h-full w-full"
      }`}
    >
      {/* Viewer Header */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-3 sm:px-4">
        {/* Left: Back to Studio + Document Info */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            aria-label="Retour au Studio"
            className="flex items-center gap-1 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] active:scale-98 transition-all shrink-0"
            onClick={onClose}
            type="button"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Studio</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badge.bg}`}
            >
              {badge.icon}
              <span>{badge.label}</span>
            </span>

            <h3 className="text-xs sm:text-sm font-semibold tracking-tight text-[var(--dsw-alias-label-primary)] truncate max-w-[160px] sm:max-w-xs md:max-w-md">
              {artifact.title}
            </h3>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            aria-label="Télécharger le document"
            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
            onClick={handleDownload}
            title="Télécharger"
            type="button"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            aria-label="Ouvrir dans un nouvel onglet"
            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors hidden sm:grid"
            onClick={handleOpenExternal}
            title="Ouvrir dans un nouvel onglet"
            type="button"
          >
            <ExternalLink className="h-4 w-4" />
          </button>

          <button
            aria-label={isFullscreen ? "Quitter plein écran" : "Plein écran"}
            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
            onClick={() => setIsFullscreen(!isFullscreen)}
            title="Plein écran"
            type="button"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <div className="h-4 w-px bg-[var(--dsw-alias-border-l1)] mx-0.5" />

          <button
            aria-label="Fermer le lecteur"
            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
            onClick={onClose}
            title="Fermer"
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Viewer Content Canvas */}
      <div className="flex-1 overflow-hidden relative">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-xs text-[var(--dsw-alias-label-secondary)]">
              <span className="animate-pulse">Opening document…</span>
            </div>
          }
        >
          {isPdf ? (
            <PdfViewer artifact={artifact} />
          ) : (
            renderViewerBody()
          )}
        </Suspense>
      </div>
    </div>
  );
};
