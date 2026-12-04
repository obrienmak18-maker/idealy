import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  FileCheck2,
  Rocket,
  Sparkles,
  Volume2,
} from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";
import {
  buildNotificationEntries,
  isNotificationRead,
  markNotificationRead,
  markNotificationsRead,
  type NotificationEntry,
} from "../../services/notificationCenter";

type FeedTab = "activity" | "whatsNew";

const UPDATES = [
  {
    descriptionKey: "notifications.newActivityDescription",
    icon: Bell,
    id: "activity-center",
    titleKey: "notifications.newActivityTitle",
  },
  {
    descriptionKey: "notifications.newVoiceDescription",
    icon: Volume2,
    id: "onboarding-voice",
    titleKey: "notifications.newVoiceTitle",
  },
  {
    descriptionKey: "notifications.newStudioDescription",
    icon: Sparkles,
    id: "shared-notifications",
    titleKey: "notifications.newStudioTitle",
  },
  {
    descriptionKey: "notifications.newLanguagesDescription",
    icon: Rocket,
    id: "languages",
    titleKey: "notifications.newLanguagesTitle",
  },
] as const;

export const NotificationCenterPage: React.FC = () => {
  const {
    messages,
    artifacts,
    language,
    setActivePage,
    setActiveConversationId,
    openArtifact,
  } = useApp();
  const { t } = useTranslation();
  const [tab, setTab] = useState<FeedTab>("activity");
  const [readRevision, setReadRevision] = useState(0);

  const entries = useMemo(
    () => buildNotificationEntries(messages, artifacts),
    [messages, artifacts]
  );
  const unreadCount = useMemo(() => {
    void readRevision;
    return entries.filter((entry) => !isNotificationRead(entry.id)).length;
  }, [entries, readRevision]);
  const locale =
    language === "en" ? "en-US" : language === "es" ? "es-ES" : "fr-FR";

  const markRead = (id: string) => {
    markNotificationRead(id);
    setReadRevision((value) => value + 1);
  };

  const openEntry = (entry: NotificationEntry) => {
    markRead(entry.id);
    if (entry.artifactId) {
      openArtifact(entry.artifactId);
      return;
    }
    setActiveConversationId(entry.conversationId);
    setActivePage("chat");
  };

  const markAllRead = () => {
    markNotificationsRead(entries.map((entry) => entry.id));
    setReadRevision((value) => value + 1);
  };

  const renderEntry = (entry: NotificationEntry) => {
    const read = isNotificationRead(entry.id);
    const Icon =
      entry.kind === "deliverable"
        ? FileCheck2
        : entry.kind === "mission-ready"
          ? Check
          : AlertTriangle;
    const titleKey =
      entry.kind === "deliverable"
        ? "notifications.deliverableTitle"
        : entry.kind === "mission-ready"
          ? "notifications.missionReadyTitle"
          : "notifications.missionAttentionTitle";
    const descKey =
      entry.kind === "deliverable"
        ? "notifications.deliverableDescription"
        : entry.kind === "mission-ready"
          ? "notifications.missionReadyDescription"
          : "notifications.missionAttentionDescription";
    const date = new Date(entry.createdAt);
    const dateLabel = Number.isNaN(date.getTime())
      ? ""
      : new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(date);

    return (
      <article
        className={`group flex gap-3 rounded-2xl border p-4 transition-colors ${
          read
            ? "border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)]/55"
            : "border-[var(--idealy-indigo)]/35 bg-[var(--idealy-indigo-bg)]/30"
        }`}
        key={entry.id}
      >
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-secondary)]">
          <Icon aria-hidden="true" className="h-4.5 w-4.5" />
        </div>
        <button
          className="min-w-0 flex-1 rounded-lg text-left focus-ring"
          onClick={() => openEntry(entry)}
          type="button"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
              {t(titleKey)}
            </h2>
            {!read && (
              <span className="rounded-full bg-[var(--idealy-indigo)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--idealy-indigo)]">
                {t("notifications.unread")}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dsw-alias-label-secondary)]">
            {t(descKey)}
          </p>
          <span className="mt-2 block text-[10px] text-[var(--dsw-alias-label-tertiary)]">
            {dateLabel}
          </span>
        </button>
        <div className="flex shrink-0 flex-col items-end justify-between gap-2">
          <ChevronRight
            aria-hidden="true"
            className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)] opacity-0 transition-opacity group-hover:opacity-100"
          />
          {!read && (
            <button
              aria-label={t("notifications.markRead")}
              className="rounded-lg p-1.5 text-[var(--dsw-alias-label-tertiary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] focus-ring"
              onClick={() => markRead(entry.id)}
              title={t("notifications.markRead")}
              type="button"
            >
              <CheckCheck aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <main className="h-full min-h-0 overflow-y-auto bg-[var(--dsw-alias-bg-base)] px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto w-full max-w-4xl">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--dsw-alias-label-tertiary)]">
              IDEALY / INBOX
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--dsw-alias-label-primary)] sm:text-3xl">
              {t("notifications.title")}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[var(--dsw-alias-label-secondary)]">
              {t("notifications.subtitle")}
            </p>
          </div>
          {tab === "activity" && (
            <button
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--dsw-alias-border-l1)] px-3 text-xs font-medium text-[var(--dsw-alias-label-secondary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] focus-ring disabled:cursor-not-allowed disabled:opacity-40"
              disabled={unreadCount === 0}
              onClick={markAllRead}
              type="button"
            >
              <CheckCheck aria-hidden="true" className="h-3.5 w-3.5" />
              {t("notifications.markAllRead")}
            </button>
          )}
        </header>

        <div
          className="mt-7 flex items-center gap-1 border-b border-[var(--dsw-alias-border-l1)]"
          role="tablist"
        >
          <button
            aria-selected={tab === "activity"}
            className={`relative -mb-px flex h-10 items-center gap-2 border-b-2 px-3 text-xs font-semibold transition-colors focus-ring ${
              tab === "activity"
                ? "border-[var(--idealy-indigo)] text-[var(--dsw-alias-label-primary)]"
                : "border-transparent text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)]"
            }`}
            onClick={() => setTab("activity")}
            role="tab"
            type="button"
          >
            {t("notifications.activity")}
            {unreadCount > 0 && (
              <span className="rounded-full bg-[var(--idealy-indigo)]/15 px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--idealy-indigo)]">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            aria-selected={tab === "whatsNew"}
            className={`relative -mb-px flex h-10 items-center gap-2 border-b-2 px-3 text-xs font-semibold transition-colors focus-ring ${
              tab === "whatsNew"
                ? "border-[var(--idealy-indigo)] text-[var(--dsw-alias-label-primary)]"
                : "border-transparent text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)]"
            }`}
            onClick={() => setTab("whatsNew")}
            role="tab"
            type="button"
          >
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            {t("notifications.whatsNew")}
          </button>
        </div>

        {tab === "activity" ? (
          <section
            aria-label={t("notifications.activity")}
            className="space-y-2.5 py-5"
          >
            {entries.length ? (
              entries.map(renderEntry)
            ) : (
              <div className="flex flex-col items-center rounded-3xl border border-dashed border-[var(--dsw-alias-border-l1)] px-5 py-14 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-tertiary)]">
                  <Bell aria-hidden="true" className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
                  {t("notifications.emptyTitle")}
                </h2>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--dsw-alias-label-secondary)]">
                  {t("notifications.emptyDescription")}
                </p>
              </div>
            )}
          </section>
        ) : (
          <section
            aria-label={t("notifications.whatsNew")}
            className="grid gap-3 py-5 sm:grid-cols-2"
          >
            <div className="rounded-2xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-4 sm:col-span-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--idealy-indigo)]">
                {t("notifications.version")}
              </p>
            </div>
            {UPDATES.map((update) => {
              const Icon = update.icon;
              return (
                <article
                  className="rounded-2xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-5"
                  key={update.id}
                >
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--dsw-alias-bg-layer-2)] text-[var(--idealy-indigo)]">
                    <Icon aria-hidden="true" className="h-4.5 w-4.5" />
                  </div>
                  <h2 className="mt-4 text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
                    {t(update.titleKey)}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--dsw-alias-label-secondary)]">
                    {t(update.descriptionKey)}
                  </p>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
};
