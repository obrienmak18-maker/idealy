import {
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Code2,
  Download,
  FileCode,
  Play,
} from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import type { Artifact, MissionBuildVerification } from "../../types";

interface ProjectSummaryCardProps {
  codeArtifacts: Artifact[];
  buildVerification?: MissionBuildVerification;
  missionTitle?: string | null;
}

export const ProjectSummaryCard: React.FC<ProjectSummaryCardProps> = ({
  codeArtifacts,
  buildVerification,
  missionTitle,
}) => {
  const { activeConversation, language } = useApp();
  const [downloading, setDownloading] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const fileCount = codeArtifacts.length;
  const projectTitle =
    missionTitle ||
    activeConversation?.title ||
    (language === "fr"
      ? "Application générée"
      : language === "es"
        ? "Aplicación generada"
        : "Generated Application");

  // Detect tech stack from file paths
  const techStack = useMemo(() => {
    const tags: string[] = [];
    const paths = codeArtifacts.map((a) => a.title.toLowerCase());
    const packageFile = codeArtifacts.find((artifact) =>
      artifact.title.replaceAll("\\", "/").endsWith("package.json")
    );
    let dependencies: Record<string, string> = {};
    if (packageFile?.content) {
      try {
        const pkg = JSON.parse(packageFile.content) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        dependencies = { ...pkg.dependencies, ...pkg.devDependencies };
      } catch {
        // A malformed or partial package manifest is not technology evidence.
      }
    }
    const hasTs = paths.some((p) => p.endsWith(".ts") || p.endsWith(".tsx"));
    const hasReact =
      Boolean(dependencies.react) ||
      paths.some((p) => p.endsWith(".tsx") || p.endsWith(".jsx"));
    const hasVite =
      Boolean(dependencies.vite) ||
      paths.some(
        (p) => p.endsWith("vite.config.ts") || p.endsWith("vite.config.js")
      );
    const hasTailwind =
      Boolean(dependencies.tailwindcss) ||
      paths.some((p) => p.includes("tailwind.config"));
    const hasHtml = paths.some((p) => p.endsWith(".html"));
    const hasNext =
      Boolean(dependencies.next) ||
      paths.some((p) => p.includes("next.config."));

    if (hasNext) tags.push("Next.js");
    else if (hasReact) tags.push("React");
    if (hasTs) tags.push("TypeScript");
    if (hasVite && !hasNext) tags.push("Vite");
    if (hasTailwind) tags.push("Tailwind CSS");
    if (!hasReact && !hasNext && hasHtml) tags.push("HTML");
    if (Boolean(dependencies["@supabase/supabase-js"])) tags.push("Supabase");
    if (Boolean(dependencies.firebase)) tags.push("Firebase");

    return tags;
  }, [codeArtifacts]);

  // Main entry points preview
  const keyFiles = useMemo(() => {
    const list: string[] = [];
    for (const a of codeArtifacts) {
      const p = a.title.replaceAll("\\", "/").replace(/^\/+/, "");
      if (
        p === "src/App.tsx" ||
        p === "src/main.tsx" ||
        p === "index.html" ||
        p === "package.json"
      ) {
        list.push(p);
      }
    }
    if (list.length === 0 && codeArtifacts[0]) {
      list.push(codeArtifacts[0].title);
    }
    return list.slice(0, 3);
  }, [codeArtifacts]);

  const projectLogo = codeArtifacts.find(
    (artifact) =>
      artifact.title.replaceAll("\\", "/").replace(/^\/+/, "") ===
      "public/brand/logo.svg"
  )?.content;
  const buildLabel =
    buildVerification?.status === "passed"
      ? language === "fr"
        ? `Build ${buildVerification.runtime ? `${buildVerification.runtime} vérifié` : "vérifié"}`
        : language === "es"
          ? `Build ${buildVerification.runtime ? `${buildVerification.runtime} verificado` : "verificado"}`
          : `Build ${buildVerification.runtime ? `${buildVerification.runtime} verified` : "verified"}`
      : buildVerification?.status === "failed"
        ? language === "fr"
          ? "Build en échec"
          : language === "es"
            ? "Build fallido"
            : "Build failed"
        : buildVerification?.status === "unsupported"
          ? language === "fr"
            ? "Runtime à configurer"
            : language === "es"
              ? "Runtime por configurar"
              : "Runtime unavailable"
          : language === "fr"
            ? "Fichiers générés"
            : language === "es"
              ? "Archivos generados"
              : "Files generated";

  const handleOpenPreview = () => {
    // Notify Studio workspace to switch to preview tab
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", {
        detail: { tab: "preview" },
      })
    );
    // Also trigger mobile drawer/workspace opening if on mobile
    window.dispatchEvent(new CustomEvent("idealy:open-workspace"));
  };

  const handleOpenCode = () => {
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", {
        detail: { tab: "code" },
      })
    );
    window.dispatchEvent(new CustomEvent("idealy:open-workspace"));
  };

  const handleDownloadZip = async () => {
    try {
      setDownloading(true);
      const { buildZip } = await import("../../utils/zip");
      const entries = codeArtifacts.map((art) => ({
        content: art.content,
        path: art.title.replaceAll("\\", "/").replace(/^\/+/, ""),
      }));
      const blob = buildZip(entries);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug =
        projectTitle
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, "-")
          .replace(/-+/g, "-") || "idealy-project";
      a.href = url;
      a.download = `${slug}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="my-3 w-full rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-gradient-to-br from-[var(--dsw-alias-bg-layer-1)] to-[var(--dsw-alias-bg-layer-2)] p-4 shadow-[0_10px_30px_rgba(0,0,0,0.14)] transition-all">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {projectLogo ? (
            <img
              alt=""
              className="h-10 w-10 shrink-0 rounded-xl border border-[var(--dsw-alias-border-l1)] object-cover"
              src={`data:image/svg+xml,${encodeURIComponent(projectLogo)}`}
            />
          ) : (
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-secondary)]">
              <FileCode className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <h4 className="text-sm font-semibold tracking-tight text-[var(--dsw-alias-label-primary)] truncate">
              {projectTitle}
            </h4>
            <div className="flex items-center gap-2 mt-0.5 text-xs text-[var(--dsw-alias-label-secondary)]">
              <span
                className={`flex items-center gap-1 font-medium text-[11px] ${buildVerification?.status === "passed" ? "text-emerald-500" : buildVerification?.status === "failed" ? "text-rose-400" : "text-[var(--dsw-alias-label-secondary)]"}`}
              >
                {buildVerification?.status === "passed" ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <FileCode className="h-3 w-3" />
                )}
                <span>{buildLabel}</span>
              </span>
              <span>•</span>
              <span className="text-[11px]">
                {fileCount}{" "}
                {fileCount > 1
                  ? language === "fr"
                    ? "fichiers générés"
                    : language === "es"
                      ? "archivos generados"
                      : "files generated"
                  : language === "fr"
                    ? "fichier généré"
                    : language === "es"
                      ? "archivo generado"
                      : "file generated"}
              </span>
            </div>
          </div>
        </div>

        {/* Tech badges */}
        <div className="hidden sm:flex flex-wrap items-center justify-end gap-1.5 max-w-[40%]">
          {techStack.map((tech) => (
            <span
              className="rounded-md bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l1)] px-2 py-0.5 text-[10px] font-medium text-[var(--dsw-alias-label-secondary)]"
              key={tech}
            >
              {tech}
            </span>
          ))}
        </div>
        <button
          aria-expanded={!collapsed}
          aria-label={
            collapsed ? "Reopen project summary" : "Collapse project summary"
          }
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)]"
          onClick={() => setCollapsed((value) => !value)}
          type="button"
        >
          {collapsed ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronUp className="h-4 w-4" />
          )}
        </button>
      </div>

      {!collapsed && (
        <>
          {/* Key files row */}
          {keyFiles.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--dsw-alias-border-l1)]/60 text-[11px] text-[var(--dsw-alias-label-tertiary)] font-mono">
              <span className="text-[10px] font-sans text-[var(--dsw-alias-label-caption)] uppercase tracking-wider mr-1">
                {language === "fr"
                  ? "Sources :"
                  : language === "es"
                    ? "Fuentes :"
                    : "Sources :"}
              </span>
              {keyFiles.map((file) => (
                <span
                  className="inline-flex items-center gap-1 rounded bg-[var(--dsw-alias-interactive-bg-hover)] px-1.5 py-0.5 text-[var(--dsw-alias-label-secondary)]"
                  key={file}
                >
                  <FileCode className="h-3 w-3 opacity-60" />
                  <span>{file}</span>
                </span>
              ))}
              {fileCount > keyFiles.length && (
                <span className="text-[10px] text-[var(--dsw-alias-label-caption)]">
                  +{fileCount - keyFiles.length}{" "}
                  {language === "fr"
                    ? "autres"
                    : language === "es"
                      ? "más"
                      : "more"}
                </span>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="mt-3 flex flex-wrap items-center gap-2 pt-2">
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 active:scale-98 transition-all"
              onClick={handleOpenPreview}
              type="button"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {language === "fr"
                  ? "Ouvrir l'Aperçu"
                  : language === "es"
                    ? "Abrir Vista Previa"
                    : "Open Preview"}
              </span>
            </button>

            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] px-3 py-1.5 text-xs font-medium text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] active:scale-98 transition-colors"
              onClick={handleOpenCode}
              type="button"
            >
              <Code2 className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
              <span>
                {language === "fr"
                  ? "Explorer le Code"
                  : language === "es"
                    ? "Explorar Código"
                    : "Explore Code"}
              </span>
            </button>

            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dsw-alias-border-l1)] bg-transparent px-3 py-1.5 text-xs font-medium text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] active:scale-98 transition-colors ml-auto"
              disabled={downloading}
              onClick={() => {
                void handleDownloadZip();
              }}
              type="button"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {language === "fr"
                  ? "Télécharger ZIP"
                  : language === "es"
                    ? "Descargar ZIP"
                    : "Download ZIP"}
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
