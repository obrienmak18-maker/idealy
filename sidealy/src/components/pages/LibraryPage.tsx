import {
  Check,
  Code2,
  Copy,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  Zap,
  Layers,
} from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";
import { hasConversationActivity } from "../../services/conversationVisibility";
import { PageFrame } from "../layout/PageFrame";

type LibraryFilter = "all" | "chats" | "artifacts" | "pinned";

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
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLocaleLowerCase();

  const activeConversationsCount = useMemo(
    () =>
      conversations
        .filter((c) => !c.isArchived)
        .filter((c) => hasConversationActivity(c, messages)).length,
    [conversations, messages]
  );

  const matchingConversations = useMemo(
    () =>
      conversations
        .filter((c) => !c.isArchived)
        .filter((c) => hasConversationActivity(c, messages))
        .filter(
          (c) =>
            !normalizedQuery ||
            c.title.toLocaleLowerCase().includes(normalizedQuery)
        )
        .filter((c) => (filter === "pinned" ? c.isPinned : true))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations, messages, normalizedQuery, filter]
  );

  const groupedConversations = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfYesterday = startOfToday - 86400000;
    const startOfLastWeek = startOfToday - 7 * 86400000;

    const today: typeof matchingConversations = [];
    const yesterday: typeof matchingConversations = [];
    const lastWeek: typeof matchingConversations = [];
    const older: typeof matchingConversations = [];

    for (const conv of matchingConversations) {
      const time = conv.updatedAt || conv.createdAt;
      if (time >= startOfToday) {
        today.push(conv);
      } else if (time >= startOfYesterday) {
        yesterday.push(conv);
      } else if (time >= startOfLastWeek) {
        lastWeek.push(conv);
      } else {
        older.push(conv);
      }
    }

    return { today, yesterday, lastWeek, older };
  }, [matchingConversations]);

  const matchingArtifacts = useMemo(
    () =>
      artifacts.filter(
        (a) =>
          !normalizedQuery ||
          a.title.toLocaleLowerCase().includes(normalizedQuery) ||
          a.type.toLocaleLowerCase().includes(normalizedQuery)
      ),
    [artifacts, normalizedQuery]
  );

  const handleCopyArtifactContent = async (
    e: React.MouseEvent,
    id: string,
    content: string
  ) => {
    e.stopPropagation();
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
      }
    } catch {
      // Fallback
    }
  };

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
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <PageFrame label={t("library.title")}>
      <div className="idealy-page-enter mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 pb-16">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--dsw-alias-label-primary)]">
              {t("library.title")}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--dsw-alias-label-secondary)] mt-0.5">
              {t("library.subtitle")}
            </p>
          </div>
          <button
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--idealy-teal-petrol)] px-3.5 text-xs font-semibold text-white shadow-sm hover:brightness-110 active:scale-95 transition-all focus-ring"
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

        {/* Search & filters bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex h-10 flex-1 items-center rounded-xl bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l2)] px-3 focus-within:border-[var(--idealy-teal-petrol)]/60 transition-colors">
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
              aria-selected={filter === "chats"}
              className={filterPillClass(filter === "chats")}
              onClick={() => setFilter("chats")}
              role="tab"
              type="button"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {t("library.filterChats")} ({activeConversationsCount})
            </button>
            <button
              aria-selected={filter === "artifacts"}
              className={filterPillClass(filter === "artifacts")}
              onClick={() => setFilter("artifacts")}
              role="tab"
              type="button"
            >
              <Code2 className="h-3.5 w-3.5" />
              {t("library.filterArtifacts")} ({artifacts.length})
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

        {/* Summary stats strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:gap-4 text-xs text-[var(--dsw-alias-label-secondary)]">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/60 px-3 py-2">
            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--idealy-teal-petrol)]" />
            <span className="truncate font-medium">
              {ti("library.statChats", { count: activeConversationsCount })}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/60 px-3 py-2">
            <Code2 className="h-3.5 w-3.5 shrink-0 text-[var(--idealy-indigo)]" />
            <span className="truncate font-medium">
              {ti("library.statArtifacts", { count: artifacts.length })}
            </span>
          </div>
        </div>

        {/* Conversations list */}
        {(filter === "all" || filter === "chats" || filter === "pinned") && (
          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dsw-alias-label-tertiary)] mb-2.5 flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
              {t("library.sectionChats")}
            </h2>

            {matchingConversations.length > 0 ? (
              <div className="space-y-6">
                {[
                  [t("library.groupToday"), groupedConversations.today],
                  [t("library.groupYesterday"), groupedConversations.yesterday],
                  [t("library.groupLastWeek"), groupedConversations.lastWeek],
                  [t("library.groupOlder"), groupedConversations.older],
                ].map(([label, items]) => {
                  const list = items as typeof matchingConversations;
                  if (list.length === 0) return null;
                  return (
                    <div className="space-y-1.5" key={label as string}>
                      <h3 className="text-[11px] font-semibold text-[var(--dsw-alias-label-tertiary)] uppercase tracking-wider px-2">
                        {label as string}
                      </h3>
                      <div className="divide-y divide-[var(--dsw-alias-border-l1)]/60 rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/70 overflow-hidden">
                        {list.map((conv) => (
                          <div
                            className="group flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-[var(--dsw-alias-interactive-bg-hover)] cursor-pointer transition-colors"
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
                            <div className="flex items-center gap-1.5 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity shrink-0">
                              <span className="text-[11px] text-[var(--dsw-alias-label-tertiary)] hidden sm:inline mr-1 tabular-nums">
                                {formatDate(conv.updatedAt)}
                              </span>
                              <button
                                aria-label={
                                  conv.isPinned
                                    ? t("library.unpin")
                                    : t("library.pin")
                                }
                                className="grid h-8 w-8 place-items-center rounded-lg hover:text-[var(--idealy-teal-petrol)] hover:bg-[var(--dsw-alias-bg-base)] transition-colors focus-ring"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  togglePinConversation(conv.id);
                                }}
                                title={
                                  conv.isPinned
                                    ? t("library.unpin")
                                    : t("library.pin")
                                }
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
                                    onConfirm: () =>
                                      deleteConversation(conv.id),
                                  });
                                }}
                                title={t("library.deleteConfirm")}
                                type="button"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : filter === "chats" || filter === "pinned" ? (
              <div className="rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/40 p-6 text-center text-xs text-[var(--dsw-alias-label-secondary)]">
                {t("library.emptyChats")}
              </div>
            ) : null}
          </section>
        )}

        {/* Deliverables grid */}
        {(filter === "all" || filter === "artifacts") && (
          <section className="mt-7">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dsw-alias-label-tertiary)] mb-2.5 flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-[var(--idealy-indigo)]" />
              {t("library.sectionArtifacts")}
            </h2>

            {matchingArtifacts.length > 0 ? (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {matchingArtifacts.map((art) => (
                  <div
                    className="group flex items-start gap-2.5 p-3.5 rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] hover:border-[var(--idealy-indigo)]/50 hover:bg-[var(--dsw-alias-interactive-bg-hover)]/40 cursor-pointer transition-all"
                    key={art.id}
                    onClick={() => openArtifact(art.id)}
                  >
                    <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase bg-[var(--idealy-indigo-bg)] text-[var(--idealy-indigo)] shrink-0 mt-0.5">
                      {art.language || art.type}
                    </span>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs sm:text-sm font-medium text-[var(--dsw-alias-label-primary)] truncate">
                        {art.title}
                      </h3>
                      <p className="text-[11px] text-[var(--dsw-alias-label-tertiary)] mt-0.5 tabular-nums">
                        {(art.content.length / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      aria-label={t("library.copy")}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity focus-ring"
                      onClick={(e) =>
                        handleCopyArtifactContent(e, art.id, art.content)
                      }
                      title={t("library.copy")}
                      type="button"
                    >
                      {copiedId === art.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            ) : filter === "artifacts" ? (
              <div className="rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/40 p-6 text-center text-xs text-[var(--dsw-alias-label-secondary)]">
                {t("library.emptyArtifacts")}
              </div>
            ) : null}
          </section>
        )}

        {/* Starter suggestions when empty */}
        {conversations.length === 0 && artifacts.length === 0 && (
          <div className="mt-8 rounded-2xl border border-[var(--idealy-teal-petrol)]/25 bg-[var(--idealy-teal-bg)]/10 p-5">
            <h2 className="text-xs sm:text-sm font-bold text-[var(--dsw-alias-label-primary)] flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[var(--idealy-teal-petrol)]" />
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
