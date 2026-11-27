import {
  ArrowUpRight,
  Code2,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Presentation,
} from "lucide-react";
import type React from "react";
import { useApp } from "../../context/AppContext";
import type { Artifact } from "../../types";

export const ArtifactCard: React.FC<{ artifact: Artifact }> = ({
  artifact,
}) => {
  const { openArtifact, activeArtifact, language } = useApp();
  const isOpen = activeArtifact?.id === artifact.id;

  // Detect deliverable subtype from extension or artifact.type
  const titleLower = artifact.title.toLowerCase();
  const isPdf = artifact.type === "pdf" || titleLower.endsWith(".pdf");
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
  const isMarkdown =
    artifact.type === "markdown" || /\.(md|mdx)$/i.test(titleLower);

  const getTypeInfo = () => {
    if (isPdf) {
      return {
        badgeBg: "bg-red-500/10 text-red-500 border-red-500/20",
        icon: <FileText className="w-4 h-4 text-red-500" />,
        label:
          language === "fr"
            ? "Document PDF"
            : language === "es"
              ? "Documento PDF"
              : "PDF Document",
      };
    }
    if (isImage) {
      return {
        badgeBg: "bg-pink-500/10 text-pink-500 border-pink-500/20",
        icon: <ImageIcon className="w-4 h-4 text-pink-500" />,
        label:
          language === "fr" ? "Image" : language === "es" ? "Imagen" : "Image",
      };
    }
    if (isVideo) {
      return {
        badgeBg: "bg-amber-500/10 text-amber-500 border-amber-500/20",
        icon: <Film className="w-4 h-4 text-amber-500" />,
        label:
          language === "fr" ? "Vidéo" : language === "es" ? "Vídeo" : "Video",
      };
    }
    if (isSlide) {
      return {
        badgeBg: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
        icon: <Presentation className="w-4 h-4 text-indigo-500" />,
        label:
          language === "fr"
            ? "Présentation"
            : language === "es"
              ? "Presentación"
              : "Slides",
      };
    }
    if (isSpreadsheet) {
      return {
        badgeBg: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
        icon: <FileSpreadsheet className="w-4 h-4 text-emerald-500" />,
        label:
          language === "fr"
            ? "Tableur / Données"
            : language === "es"
              ? "Hoja de cálculo"
              : "Spreadsheet",
      };
    }
    if (isMarkdown) {
      return {
        badgeBg: "bg-violet-500/10 text-violet-500 border-violet-500/20",
        icon: <FileText className="w-4 h-4 text-violet-500" />,
        label:
          language === "fr"
            ? "Rapport Markdown"
            : language === "es"
              ? "Informe Markdown"
              : "Markdown Report",
      };
    }
    if (artifact.type === "code") {
      return {
        badgeBg: "bg-sky-500/10 text-sky-500 border-sky-500/20",
        icon: <Code2 className="w-4 h-4 text-sky-500" />,
        label:
          language === "fr"
            ? "Source Code"
            : language === "es"
              ? "Código fuente"
              : "Source Code",
      };
    }
    return {
      badgeBg: "bg-[var(--idealy-teal-bg)] text-[var(--idealy-teal-petrol)] border-[var(--idealy-teal-petrol)]/20",
      icon: <FileText className="w-4 h-4 text-[var(--idealy-teal-petrol)]" />,
      label:
        language === "fr"
          ? "Document"
          : language === "es"
            ? "Documento"
            : "Document",
    };
  };

  const typeInfo = getTypeInfo();

  const handleOpen = () => {
    openArtifact(artifact.id);
    // On mobile or tablet, also trigger workspace open
    window.dispatchEvent(new CustomEvent("idealy:open-workspace"));
  };

  return (
    <button
      aria-label={`Ouvrir le livrable ${artifact.title}`}
      aria-pressed={isOpen}
      className={`my-2 w-full p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 ${
        isOpen
          ? "border-[var(--idealy-teal-petrol)] bg-[var(--idealy-teal-bg)]/30 shadow-xs"
          : "border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)] hover:border-[var(--idealy-teal-petrol)]/50 hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
      }`}
      onClick={handleOpen}
      type="button"
    >
      <span className="flex items-center gap-3 min-w-0">
        <span className="p-2 rounded-lg bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l1)] flex-shrink-0">
          {typeInfo.icon}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[var(--dsw-alias-label-primary)] truncate">
            {artifact.title}
          </span>
          <span className="inline-flex items-center gap-1.5 mt-0.5">
            <span
              className={`rounded-md border px-1.5 py-0.2 text-[10px] font-medium ${typeInfo.badgeBg}`}
            >
              {typeInfo.label}
            </span>
          </span>
        </span>
      </span>

      <span className="flex items-center gap-1.5 text-xs text-[var(--idealy-teal-petrol)] font-medium flex-shrink-0">
        <span>
          {isOpen
            ? language === "fr"
              ? "Actif"
              : language === "es"
                ? "Activo"
                : "Active"
            : language === "fr"
              ? "Consulter"
              : language === "es"
                ? "Ver"
                : "View"}
        </span>
        <ArrowUpRight className="w-3.5 h-3.5" />
      </span>
    </button>
  );
};
