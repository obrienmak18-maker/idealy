import {
  Download,
  Eye,
  ExternalLink,
  FolderGit2,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import { hasConversationActivity } from "../../services/conversationVisibility";
import { useTranslation } from "../../services/i18n";
import { PageFrame } from "../layout/PageFrame";

type LibraryFilter = "all" | "media" | "projects" | "chats" | "pinned";

interface MediaGalleryItem {
  id: string;
  conversationId: string;
  conversationTitle: string;
  url: string;
  label: string;
  source: string;
  createdAt: number;
}

/**
 * srcDoc is suitable for a self-contained HTML file. Vite/React apps with
 * local entry points must be previewed in the real Studio runtime instead.
 */
function isStandaloneHtmlPreview(content: string): boolean {
  const localReference = /(?:src|href|poster)\s*=\s*["'](?!https?:\/\/|\/\/|data:|blob:|#)[^"']+/i;
  return !localReference.test(content);
}

export const LibraryPage: React.FC = () => {
  const { t, ti } = useTranslation();
  const {
    artifacts,
    conversations,
    createConversation,
    deleteConversation,
    language,
    messages,
    openArtifact,
    openConfirmModal,
    setActiveConversationId,
    setActivePage,
    setDraft,
    togglePinConversation,
  } = useApp();

  const localeTag =
    language === "en" ? "en-US" : language === "es" ? "es-ES" : "fr-FR";

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("all");

  const normalizedQuery = query.trim().toLocaleLowerCase();

  const conversationTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of conversations) {
      map.set(c.id, c.title);
    }
    return map;
  }, [conversations]);

  const activeConversations = useMemo(
    () =>
      conversations
        .filter((c) => !c.isArchived)
        .filter((c) => hasConversationActivity(c, messages))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations, messages]
  );

  // Extract visual media generated via Gemini Native Image, Fal.ai, Pexels, or Markdown images
  const mediaItems = useMemo<MediaGalleryItem[]>(() => {
    const seenUrls = new Set<string>();
    const items: MediaGalleryItem[] = [];

    for (const msg of messages) {
      const convTitle =
        conversationTitleMap.get(msg.conversationId) || "Studio";
      for (const act of msg.activities ?? []) {
        if (act.state !== "output-available" || !act.output) continue;
        const output = act.output as Record<string, unknown>;
        if (act.kind === "generateImage" && Array.isArray(output.images)) {
          for (const [idx, rawImg] of (
            output.images as Array<{ url?: string; dimensions?: string }>
          ).entries()) {
            if (!rawImg?.url || seenUrls.has(rawImg.url)) continue;
            seenUrls.add(rawImg.url);
            items.push({
              id: `${msg.id}-${act.toolCallId}-${idx}`,
              conversationId: msg.conversationId,
              conversationTitle: convTitle,
              url: rawImg.url,
              label:
                typeof output.prompt === "string"
                  ? output.prompt
                  : "Image générée",
              source:
                typeof output.provider === "string"
                  ? output.provider
                  : "Gemini Image",
              createdAt: msg.createdAt,
            });
          }
        }
        if (act.kind === "searchImages" && Array.isArray(output.photos)) {
          for (const [idx, photo] of (
            output.photos as Array<{
              url?: string;
              previewUrl?: string;
              src?: string;
              alt?: string;
              photographer?: string;
            }>
          ).entries()) {
            const url = photo.previewUrl || photo.src || photo.url;
            if (!url || seenUrls.has(url)) continue;
            seenUrls.add(url);
            items.push({
              id: `${msg.id}-${act.toolCallId}-px-${idx}`,
              conversationId: msg.conversationId,
              conversationTitle: convTitle,
              url,
              label: photo.alt || photo.photographer || "Photo Pexels",
              source: "Pexels",
              createdAt: msg.createdAt,
            });
          }
        }
      }

      const mdImageRegex =
        /!\[([^\]]*)\]\(((?:https?:\/\/|data:image\/)[^)]+)\)/g;
      for (const match of msg.content.matchAll(mdImageRegex)) {
        const [, alt, url] = match;
        if (!url || seenUrls.has(url)) continue;
        seenUrls.add(url);
        items.push({
          id: `${msg.id}-md-${items.length}`,
          conversationId: msg.conversationId,
          conversationTitle: convTitle,
          url,
          label: alt || convTitle,
          source: "Visuel",
          createdAt: msg.createdAt,
        });
      }
    }

    return items
      .filter(
        (item) =>
          !normalizedQuery ||
          item.label.toLocaleLowerCase().includes(normalizedQuery) ||
          item.conversationTitle.toLocaleLowerCase().includes(normalizedQuery)
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [messages, conversationTitleMap, normalizedQuery]);

  // Group artifacts by project/conversation so 35 generated files appear as crisp Project Cards!
  const projectBundles = useMemo(() => {
    const groups = new Map<
      string,
      {
        conversationId: string;
        title: string;
        fileCount: number;
        totalBytes: number;
        primaryArtifactId: string;
        previewArtifactId: string | null;
        previewHtml: string | null;
        updatedAt: number;
        languages: Set<string>;
      }
    >();

    for (const art of artifacts) {
      if (
        normalizedQuery &&
        !art.title.toLocaleLowerCase().includes(normalizedQuery) &&
        !(conversationTitleMap.get(art.conversationId) || "")
          .toLocaleLowerCase()
          .includes(normalizedQuery)
      ) {
        continue;
      }
      const existing = groups.get(art.conversationId);
      const convTitle =
        conversationTitleMap.get(art.conversationId) || art.title;
      const isHtmlArtifact =
        art.type === "html" ||
        art.mimeType === "text/html" ||
        /\.html?$/i.test(art.title);
      const isHtmlPreview =
        isHtmlArtifact && isStandaloneHtmlPreview(art.content);
      if (!existing) {
        groups.set(art.conversationId, {
          conversationId: art.conversationId,
          title: convTitle,
          fileCount: 1,
          totalBytes: art.content.length,
          primaryArtifactId: art.id,
          previewArtifactId: isHtmlPreview ? art.id : null,
          previewHtml: isHtmlPreview ? art.content : null,
          updatedAt: art.createdAt,
          languages: new Set([art.language || art.type]),
        });
      } else {
        existing.fileCount += 1;
        existing.totalBytes += art.content.length;
        if (art.createdAt > existing.updatedAt) {
          existing.updatedAt = art.createdAt;
        }
        if (art.title.endsWith("App.tsx") || art.title.endsWith("index.html")) {
          existing.primaryArtifactId = art.id;
        }
        if (isHtmlPreview) {
          existing.previewArtifactId = art.id;
          existing.previewHtml = art.content;
        }
        existing.languages.add(art.language || art.type);
      }
    }

    return [...groups.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [artifacts, conversationTitleMap, normalizedQuery]);

  const matchingConversations = useMemo(
    () =>
      activeConversations
        .filter(
          (c) =>
            !normalizedQuery ||
            c.title.toLocaleLowerCase().includes(normalizedQuery)
        )
        .filter((c) => (filter === "pinned" ? c.isPinned : true)),
    [activeConversations, normalizedQuery, filter]
  );

  const handleLaunchWithPrompt = (prompt: string, title?: string) => {
    createConversation(undefined, title ?? t("library.newCreationTitle"));
    setDraft(prompt);
    setActivePage("chat");
  };

  const filterPillClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all shrink-0 active:scale-95 focus-ring ${
      active
        ? "bg-[var(--idealy-teal-petrol)] text-white shadow-xs"
        : "bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-secondary)] border border-[var(--dsw-alias-border-l2)] hover:border-[var(--dsw-alias-border-l3)] hover:text-[var(--dsw-alias-label-primary)]"
    }`;

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString(localeTag, {
      day: "numeric",
      month: "short",
    });

  return (
    <PageFrame label={t("library.title")}>
      <div className="idealy-page-enter mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 pb-20 space-y-6">
        {/* Gemini My Stuff / ChatGPT Library Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--dsw-alias-label-primary)]">
              {t("library.title")}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--dsw-alias-label-secondary)] mt-0.5">
              {t("library.subtitle")}
            </p>
          </div>
          <button
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] px-4 text-xs font-semibold text-white shadow-sm hover:opacity-95 active:scale-95 transition-all focus-ring"
            onClick={() => {
              createConversation();
              setActivePage("chat");
            }}
            type="button"
          >
            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
            {t("library.newChat")}
          </button>
        </div>

        {/* Search + Filter Pills */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex h-10 flex-1 items-center rounded-full bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l2)] px-3.5 focus-within:border-[var(--idealy-teal-petrol)]/60 transition-colors">
            <Search className="h-4 w-4 shrink-0 text-[var(--dsw-alias-label-tertiary)] mr-2.5" />
            <input
              aria-label={t("library.searchPlaceholder")}
              className="min-w-0 flex-1 bg-transparent text-xs sm:text-sm text-[var(--dsw-alias-label-primary)] placeholder:text-[var(--dsw-alias-label-caption)] outline-none"
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("library.searchPlaceholder")}
              value={query}
            />
            {query && (
              <button
                aria-label={t("library.searchPlaceholder")}
                className="p-1 text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)] focus-ring rounded"
                onClick={() => setQuery("")}
                type="button"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            aria-label={t("library.title")}
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none"
            role="tablist"
          >
            <button
              aria-selected={filter === "all"}
              className={filterPillClass(filter === "all")}
              onClick={() => setFilter("all")}
              role="tab"
              type="button"
            >
              {t("library.filterAll")}
            </button>
            <button
              aria-selected={filter === "media"}
              className={filterPillClass(filter === "media")}
              onClick={() => setFilter("media")}
              role="tab"
              type="button"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {language === "fr"
                ? "Médias"
                : language === "es"
                  ? "Medios"
                  : "Media"}{" "}
              ({mediaItems.length})
            </button>
            <button
              aria-selected={filter === "projects"}
              className={filterPillClass(filter === "projects")}
              onClick={() => setFilter("projects")}
              role="tab"
              type="button"
            >
              <FolderGit2 className="h-3.5 w-3.5" />
              {language === "fr"
                ? "Projets"
                : language === "es"
                  ? "Proyectos"
                  : "Projects"}{" "}
              ({projectBundles.length})
            </button>
            <button
              aria-selected={filter === "chats"}
              className={filterPillClass(filter === "chats")}
              onClick={() => setFilter("chats")}
              role="tab"
              type="button"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {t("library.filterChats")} ({activeConversations.length})
            </button>
            <button
              aria-selected={filter === "pinned"}
              className={filterPillClass(filter === "pinned")}
              onClick={() => setFilter("pinned")}
              role="tab"
              type="button"
            >
              <Pin className="h-3.5 w-3.5" />
              {t("library.filterPinned")}
            </button>
          </div>
        </div>

        {/* Media & Images Strip (Gemini My-Stuff Visual Wall) */}
        {(filter === "all" || filter === "media") && mediaItems.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dsw-alias-label-tertiary)] flex items-center gap-1.5">
              <ImageIcon className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
              {language === "fr"
                ? "Images & Médias créés"
                : language === "es"
                  ? "Imágenes y Medios"
                  : "Images & Media"}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {(filter === "all" ? mediaItems.slice(0, 8) : mediaItems).map(
                (item) => (
                  <div
                    className="group relative overflow-hidden rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] transition-all hover:border-[var(--idealy-teal-petrol)]/50 hover:-translate-y-0.5"
                    key={item.id}
                  >
                    <a
                      className="block aspect-[4/3] overflow-hidden bg-[var(--dsw-alias-bg-base)]"
                      href={item.url}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <img
                        alt={item.label}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                        src={item.url}
                      />
                    </a>
                    <div className="flex items-center justify-between gap-2 p-2.5">
                      <button
                        className="min-w-0 flex-1 text-left"
                        onClick={() => {
                          setActiveConversationId(item.conversationId);
                          setActivePage("chat");
                        }}
                        type="button"
                      >
                        <p className="truncate text-xs font-medium text-[var(--dsw-alias-label-primary)] group-hover:text-[var(--idealy-teal-petrol)]">
                          {item.label}
                        </p>
                        <p className="truncate text-[10px] text-[var(--dsw-alias-label-tertiary)]">
                          {item.source} · {formatDate(item.createdAt)}
                        </p>
                      </button>
                      <a
                        aria-label="Ouvrir"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)]"
                        download={`idealy-${item.id}.png`}
                        href={item.url}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                )
              )}
            </div>
          </section>
        )}

        {/* Projects Grid (Grouped Studio Apps) */}
        {(filter === "all" || filter === "projects") && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dsw-alias-label-tertiary)] flex items-center gap-1.5">
              <FolderGit2 className="h-3.5 w-3.5 text-[var(--idealy-indigo)]" />
              {language === "fr"
                ? "Applications & Projets"
                : language === "es"
                  ? "Aplicaciones y Proyectos"
                  : "Apps & Projects"}
            </h2>
            {projectBundles.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {projectBundles.map((proj) => (
                  <div
                    className="group flex flex-col justify-between rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/85 p-4 transition-all hover:border-[var(--idealy-indigo)]/50 hover:bg-[var(--dsw-alias-bg-layer-2)]"
                    key={proj.conversationId}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dsw-alias-label-tertiary)]">
                          {language === "fr" ? "Application" : language === "es" ? "Aplicación" : "Application"}
                        </span>
                        <span className="rounded-full bg-[var(--dsw-alias-bg-base)] border border-[var(--dsw-alias-border-l1)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dsw-alias-label-secondary)] tabular-nums">
                          {proj.fileCount}{" "}
                          {proj.fileCount > 1 ? "fichiers" : "fichier"}
                        </span>
                      </div>
                      <div className="mt-3 aspect-[16/10] overflow-hidden rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[#f7f8fa]">
                        {proj.previewHtml ? (
                          <iframe
                            className="pointer-events-none h-full w-full border-0 bg-white"
                            loading="lazy"
                            sandbox="allow-scripts"
                            srcDoc={proj.previewHtml}
                            title={language === "fr" ? `Aperçu de ${proj.title}` : `Preview of ${proj.title}`}
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-[#687080]">
                            <Eye className="h-5 w-5 opacity-70" />
                            <span className="text-[11px] font-medium">
                              {language === "fr"
                                ? "Ouvrez le Studio pour lancer l’aperçu interactif"
                                : language === "es"
                                  ? "Abre Studio para iniciar la vista previa interactiva"
                                  : "Open Studio to start the interactive preview"}
                            </span>
                          </div>
                        )}
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-[var(--dsw-alias-label-primary)] truncate">
                        {proj.title}
                      </h3>
                      <p className="mt-1 text-[11px] text-[var(--dsw-alias-label-tertiary)]">
                        {[...proj.languages].slice(0, 3).join(" · ")} ·{" "}
                        {(proj.totalBytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2 pt-3 border-t border-[var(--dsw-alias-border-l1)]/70">
                      <button
                        className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[var(--idealy-indigo)]/15 px-3 text-xs font-semibold text-[var(--idealy-indigo)] hover:bg-[var(--idealy-indigo)]/25 transition-colors"
                        onClick={() => {
                          setActiveConversationId(proj.conversationId);
                          setActivePage("chat");
                        }}
                        type="button"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {language === "fr"
                          ? "Ouvrir le studio"
                          : language === "es"
                            ? "Abrir estudio"
                            : "Open Studio"}
                      </button>
                      {proj.previewArtifactId && (
                        <button
                          className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--dsw-alias-border-l2)] px-3 text-xs font-medium text-[var(--dsw-alias-label-secondary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)]"
                          onClick={() => openArtifact(proj.previewArtifactId!)}
                          type="button"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {language === "fr" ? "Voir l’aperçu" : language === "es" ? "Ver vista previa" : "Preview"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : filter === "projects" ? (
              <div className="rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/40 p-6 text-center text-xs text-[var(--dsw-alias-label-secondary)]">
                {t("library.emptyArtifacts")}
              </div>
            ) : null}
          </section>
        )}

        {/* Recent Discussions */}
        {(filter === "all" || filter === "chats" || filter === "pinned") && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dsw-alias-label-tertiary)] flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
              {t("library.sectionChats")}
            </h2>
            {matchingConversations.length > 0 ? (
              <div className="divide-y divide-[var(--dsw-alias-border-l1)]/60 rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/70 overflow-hidden">
                {matchingConversations.map((conv) => (
                  <div
                    className="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--dsw-alias-interactive-bg-hover)] cursor-pointer transition-colors"
                    key={conv.id}
                    onClick={() => {
                      setActiveConversationId(conv.id);
                      setActivePage("chat");
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--dsw-alias-label-tertiary)] group-hover:text-[var(--idealy-teal-petrol)] transition-colors" />
                      <span className="text-xs sm:text-sm font-medium text-[var(--dsw-alias-label-primary)] group-hover:text-[var(--idealy-teal-petrol)] transition-colors truncate">
                        {conv.title}
                      </span>
                      {conv.isPinned && (
                        <Pin className="h-3 w-3 text-[var(--idealy-teal-petrol)] fill-current shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-[var(--dsw-alias-label-tertiary)] hidden sm:inline mr-1 tabular-nums">
                        {formatDate(conv.updatedAt)}
                      </span>
                      <button
                        aria-label={
                          conv.isPinned ? t("library.unpin") : t("library.pin")
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg hover:text-[var(--idealy-teal-petrol)] hover:bg-[var(--dsw-alias-bg-base)] transition-colors focus-ring"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePinConversation(conv.id);
                        }}
                        type="button"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        aria-label={t("library.deleteConfirm")}
                        className="grid h-8 w-8 place-items-center rounded-lg hover:text-red-500 hover:bg-red-500/10 transition-colors focus-ring"
                        onClick={(e) => {
                          e.stopPropagation();
                          openConfirmModal({
                            title: t("library.deleteTitle"),
                            confirmLabel: t("library.deleteConfirm"),
                            isDestructive: true,
                            message: ti("library.deleteMessage", {
                              title: conv.title,
                            }),
                            onConfirm: () => deleteConversation(conv.id),
                          });
                        }}
                        type="button"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/40 p-6 text-center text-xs text-[var(--dsw-alias-label-secondary)]">
                {t("library.emptyChats")}
              </div>
            )}
          </section>
        )}

        {/* Starter suggestions when empty */}
        {activeConversations.length === 0 && artifacts.length === 0 && (
          <div className="rounded-2xl border border-[var(--idealy-teal-petrol)]/25 bg-[var(--idealy-teal-bg)]/10 p-5">
            <h2 className="text-xs sm:text-sm font-bold text-[var(--dsw-alias-label-primary)] flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-[var(--idealy-teal-petrol)]" />
              {t("library.suggestedTitle")}
            </h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <button
                className="flex items-center gap-3 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-3.5 text-left hover:border-[var(--idealy-teal-petrol)] transition-all focus-ring"
                onClick={() =>
                  handleLaunchWithPrompt(
                    t("library.suggestedWebPrompt"),
                    t("library.suggestedWebTitle")
                  )
                }
                type="button"
              >
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--idealy-teal-bg)] text-[var(--idealy-teal-petrol)]">
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[var(--dsw-alias-label-primary)]">
                    {t("library.suggestedWebTitle")}
                  </h3>
                  <p className="text-[11px] text-[var(--dsw-alias-label-secondary)] mt-0.5">
                    {t("library.suggestedWebDesc")}
                  </p>
                </div>
              </button>
              <button
                className="flex items-center gap-3 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-3.5 text-left hover:border-[var(--idealy-indigo)] transition-all focus-ring"
                onClick={() =>
                  handleLaunchWithPrompt(
                    t("library.suggestedApiPrompt"),
                    t("library.suggestedApiTitle")
                  )
                }
                type="button"
              >
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--idealy-indigo-bg)] text-[var(--idealy-indigo)]">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[var(--dsw-alias-label-primary)]">
                    {t("library.suggestedApiTitle")}
                  </h3>
                  <p className="text-[11px] text-[var(--dsw-alias-label-secondary)] mt-0.5">
                    {t("library.suggestedApiDesc")}
                  </p>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </PageFrame>
  );
};
