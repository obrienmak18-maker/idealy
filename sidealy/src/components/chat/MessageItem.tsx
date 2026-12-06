import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Paperclip,
  Pencil,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import { buildRunForMessage } from "../../services/agentRegistry";
import { useTranslation } from "../../services/i18n";
import type { Message, Run } from "../../types";
import { ArtifactCard } from "./ArtifactCard";
import { AssistantActivity } from "./AssistantActivity";
import { CodeBlock } from "./CodeBlock";
import { getConnectorBrandLogo } from "../connectors/brand-logos";
import { DEFAULT_CONNECTORS_CATALOG } from "../connectors/default-connectors";
import {
  getStoredVoicePreference,
  resolveEffectiveVoice,
  speakWithGeminiVoice,
  stopVoicePreview,
} from "../../services/liveVoices";
import { MissionPlanCard } from "./MissionPlanCard";
import { ProjectSummaryCard } from "./ProjectSummaryCard";
import { RunStage } from "./RunStage";

export const MessageItem: React.FC<{ message: Message }> = ({ message }) => {
  const {
    activeMessages,
    artifacts,
    openConfirmModal,
    sendMessage,
    userWay,
    language,
  } = useApp();
  const { t } = useTranslation();
  const localeTag =
    language === "en" ? "en-US" : language === "es" ? "es-ES" : "fr-FR";
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<"liked" | "disliked" | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [variants] = useState<{ content: string; createdAt: number }[]>(
    () =>
      (
        message as unknown as {
          variants?: { content: string; createdAt: number }[];
        }
      ).variants || [{ content: message.content, createdAt: message.createdAt }]
  );
  const [variantIndex, setVariantIndex] = useState(() =>
    Math.max(0, variants.length - 1)
  );

  const handleStartEdit = () => {
    setEditContent(message.content);
    setIsEditing(true);
  };

  const handleSaveAndSend = () => {
    if (!editContent.trim()) {
      return;
    }
    const messageIndex = activeMessages.findIndex(
      (item) => item.id === message.id
    );
    const hasFollowingMessages =
      messageIndex >= 0 && messageIndex < activeMessages.length - 1;
    const submitEdit = () => {
      setIsEditing(false);
      void sendMessage(editContent.trim(), message.attachments, {
        replaceMessageId: message.id,
      });
    };

    if (hasFollowingMessages) {
      openConfirmModal({
        confirmLabel: t("chat.replaceAndSend"),
        isDestructive: true,
        message: t("chat.confirmEditMessage"),
        onConfirm: submitEdit,
        title: t("chat.confirmEditTitle"),
      });
      return;
    }

    submitEdit();
  };

  const handleRegenerate = () => {
    const messageIndex = activeMessages.findIndex(
      (item) => item.id === message.id
    );
    if (messageIndex < 0) {
      return;
    }

    const sourceMessage = activeMessages
      .slice(0, messageIndex)
      .reverse()
      .find((item) => item.role === "user");
    if (!sourceMessage) {
      return;
    }

    const regenerate = () => {
      const selectedAgent = message.run?.turns[0]?.agentId;
      void sendMessage(sourceMessage.content, sourceMessage.attachments, {
        agents: selectedAgent ? [selectedAgent] : undefined,
        replaceMessageId: sourceMessage.id,
      });
    };

    if (messageIndex < activeMessages.length - 1) {
      openConfirmModal({
        confirmLabel: t("chat.regenerate"),
        isDestructive: true,
        message: t("chat.confirmRegenerateMessage"),
        onConfirm: regenerate,
        title: t("chat.confirmRegenerateTitle"),
      });
      return;
    }

    regenerate();
  };

  const handleNavigateVariant = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= variants.length) {
      return;
    }
    setVariantIndex(nextIndex);
    message.content = variants[nextIndex].content;
  };

  const toggleSpeech = async () => {
    if (speaking) {
      stopVoicePreview();
      setSpeaking(false);
      return;
    }
    const cleanText = message.content
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim();
    if (!cleanText) {
      return;
    }
    const voiceId =
      resolveEffectiveVoice(userWay, getStoredVoicePreference()) ?? "Charon";
    setSpeaking(true);
    const started = await speakWithGeminiVoice({
      voiceId,
      lang: localeTag.startsWith("fr")
        ? "fr"
        : localeTag.startsWith("es")
          ? "es"
          : "en",
      wayLabel: userWay || "Idealy Studio",
      text: cleanText,
      onEnded: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!started) {
      setSpeaking(false);
    }
  };

  const isUser = message.role === "user";
  const timeFormatted = new Date(message.createdAt).toLocaleTimeString(
    localeTag,
    {
      hour: "2-digit",
      minute: "2-digit",
    }
  );

  const handleCopyMessage = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(message.content);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Fallback
    }
  };

  const messageArtifacts = useMemo(
    () => artifacts.filter((a) => message.artifactIds?.includes(a.id)),
    [artifacts, message.artifactIds]
  );
  const codeArtifacts = useMemo(
    () => messageArtifacts.filter((a) => a.type === "code"),
    [messageArtifacts]
  );
  const nonCodeArtifacts = useMemo(
    () => messageArtifacts.filter((a) => a.type !== "code"),
    [messageArtifacts]
  );
  const connectorActivities = (message.activities ?? []).filter(
    (activity) => activity.kind === "connectorAction"
  );

  // Parse inline elements (images, markdown links, bare URLs, bold, code)
  const parseInline = (text: string) => {
    const regex =
      /(!\[[^\]]*\]\((?:https?:\/\/|data:image\/)[^)]+\)|\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s<)]+)/g;
    const parts = text.split(regex);

    return parts.map((chunk, i) => {
      if (!chunk) {
        return null;
      }
      const imageMatch = chunk.match(
        /^!\[([^\]]*)\]\(((?:https?:\/\/|data:image\/)[^)]+)\)$/
      );
      if (imageMatch) {
        const [, altText, imageUrl] = imageMatch;
        return (
          <span
            className="my-2 block overflow-hidden rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)] shadow-sm max-w-md"
            key={i}
          >
            <img
              alt={altText || "Generated illustration"}
              className="w-full max-h-[340px] object-cover"
              loading="lazy"
              src={imageUrl}
            />
            {altText && (
              <span className="block px-3 py-1.5 text-[11px] text-[var(--dsw-alias-label-secondary)] border-t border-[var(--dsw-alias-border-l1)] truncate">
                {altText}
              </span>
            )}
          </span>
        );
      }

      const linkMatch = chunk.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        let host = href;
        try {
          host = new URL(href).hostname.replace(/^www\./, "");
        } catch {
          // keep fallback
        }
        return (
          <a
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[13px] font-medium text-[var(--idealy-teal-petrol)] underline decoration-[var(--idealy-teal-petrol)]/40 underline-offset-2 hover:bg-[var(--idealy-teal-petrol)]/10 transition-colors"
            href={href}
            key={i}
            rel="noopener noreferrer"
            target="_blank"
            title={`${label} · ${host}`}
          >
            <span>{label}</span>
            <ExternalLink
              aria-hidden="true"
              className="h-3 w-3 shrink-0 opacity-75"
            />
          </a>
        );
      }

      if (/^https?:\/\/[^\s<)]+$/.test(chunk)) {
        const cleanedUrl = chunk.replace(/[.,;!?]+$/, "");
        const trailing = chunk.slice(cleanedUrl.length);
        let host = cleanedUrl;
        try {
          host = new URL(cleanedUrl).hostname.replace(/^www\./, "");
        } catch {
          // fallback
        }
        return (
          <span key={i}>
            <a
              className="inline-flex items-center gap-1 rounded-full border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)] px-2 py-0.5 text-xs font-medium text-[var(--idealy-teal-petrol)] hover:border-[var(--idealy-teal-petrol)]/50 hover:bg-[var(--idealy-teal-petrol)]/10 transition-colors"
              href={cleanedUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <span className="truncate max-w-[220px]">{host}</span>
              <ExternalLink
                aria-hidden="true"
                className="h-3 w-3 shrink-0 opacity-80"
              />
            </a>
            {trailing}
          </span>
        );
      }

      if (chunk.startsWith("**") && chunk.endsWith("**")) {
        return (
          <strong
            className="font-semibold text-[var(--dsw-alias-label-primary)]"
            key={i}
          >
            {chunk.slice(2, -2)}
          </strong>
        );
      }
      if (chunk.startsWith("`") && chunk.endsWith("`")) {
        return (
          <code
            className="px-1.5 py-0.5 rounded bg-[var(--dsw-alias-interactive-bg-hover)] border border-[var(--dsw-alias-border-l3)] font-mono text-xs text-[var(--dsw-alias-label-primary)]"
            key={i}
          >
            {chunk.slice(1, -1)}
          </code>
        );
      }
      return chunk;
    });
  };

  // Markdown parsing logic for standard blocks
  const renderFormattedContent = (content: string) => {
    if (!content.trim()) {
      return null;
    }

    // Split code blocks
    const parts = content.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
      if (part.startsWith("```") && part.endsWith("```")) {
        const lines = part.slice(3, -3).trim().split("\n");
        const firstLine = lines[0].trim();
        const hasLang = !firstLine.includes(" ") && firstLine.length < 15;
        const language = hasLang ? firstLine : "text";
        const code = hasLang ? lines.slice(1).join("\n") : lines.join("\n");
        return <CodeBlock code={code} key={index} language={language} />;
      }

      // Check if this part contains tables
      if (part.includes("|") && part.includes("\n")) {
        const lines = part.split("\n");
        const tableLines = lines.filter(
          (l) => l.trim().startsWith("|") && l.trim().endsWith("|")
        );
        if (tableLines.length >= 2) {
          return (
            <div
              className="my-3 overflow-x-auto rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-base)] shadow-sm"
              key={index}
            >
              <table className="w-full text-left text-xs md:text-sm border-collapse">
                <tbody>
                  {tableLines.map((row, rIdx) => {
                    const cells = row
                      .split("|")
                      .slice(1, -1)
                      .map((c) => c.trim());
                    if (
                      cells.every((c) => c.replace(/[:-]/g, "").length === 0)
                    ) {
                      return null;
                    }
                    const isHeader = rIdx === 0;
                    return (
                      <tr
                        className={
                          isHeader
                            ? "bg-[var(--dsw-alias-interactive-bg-hover)]/70 font-semibold border-b border-[var(--dsw-alias-border-l2)]"
                            : "border-b border-[var(--dsw-alias-border-l3)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]/30 transition-colors"
                        }
                        key={rIdx}
                      >
                        {cells.map((cell, cIdx) =>
                          isHeader ? (
                            <th
                              className="px-3.5 py-2.5 text-[var(--dsw-alias-label-primary)] font-medium"
                              key={cIdx}
                            >
                              {cell}
                            </th>
                          ) : (
                            <td
                              className="px-3.5 py-2 text-[var(--dsw-alias-label-primary)]"
                              key={cIdx}
                            >
                              {parseInline(cell)}
                            </td>
                          )
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        }
      }

      // Standard paragraphs, headings, bullet lists
      const textLines = part.split("\n");
      return (
        <div className="space-y-2 leading-relaxed" key={index}>
          {textLines.map((line, lIdx) => {
            const trimmed = line.trim();
            if (!trimmed) {
              return <div className="h-1.5" key={lIdx} />;
            }

            if (trimmed.startsWith("# ")) {
              return (
                <h2
                  className="text-lg font-bold text-[var(--dsw-alias-label-primary)] mt-4 mb-1.5"
                  key={lIdx}
                >
                  {parseInline(trimmed.slice(2))}
                </h2>
              );
            }
            if (trimmed.startsWith("## ")) {
              return (
                <h3
                  className="text-base font-semibold text-[var(--dsw-alias-label-primary)] mt-4 mb-1"
                  key={lIdx}
                >
                  {parseInline(trimmed.slice(3))}
                </h3>
              );
            }
            if (trimmed.startsWith("### ")) {
              return (
                <h4
                  className="text-base font-semibold text-[var(--dsw-alias-label-primary)] mt-4 mb-1"
                  key={lIdx}
                >
                  {parseInline(trimmed.replace("### ", ""))}
                </h4>
              );
            }
            if (trimmed.startsWith("#### ")) {
              return (
                <h5
                  className="text-sm font-semibold text-[var(--dsw-alias-label-primary)] mt-3 mb-1"
                  key={lIdx}
                >
                  {parseInline(trimmed.replace("#### ", ""))}
                </h5>
              );
            }
            if (/^[-*]\s+/.test(trimmed)) {
              return (
                <div className="flex items-start gap-2 ml-2 my-0.5" key={lIdx}>
                  <span className="text-[var(--idealy-teal-petrol)] font-bold mt-1 text-xs">
                    •
                  </span>
                  <span>{parseInline(trimmed.replace(/^[-*]\s+/, ""))}</span>
                </div>
              );
            }
            const numberedMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
            if (numberedMatch) {
              return (
                <div className="flex items-start gap-2 ml-2 my-0.5" key={lIdx}>
                  <span className="text-[var(--idealy-teal-petrol)] font-semibold text-xs mt-0.5 min-w-[16px]">
                    {numberedMatch[1]}
                  </span>
                  <span>{parseInline(numberedMatch[2])}</span>
                </div>
              );
            }
            if (trimmed.startsWith("> ")) {
              return (
                <blockquote
                  className="border-l-2 border-[var(--idealy-teal-petrol)]/60 pl-3 py-0.5 text-[var(--dsw-alias-label-secondary)] italic"
                  key={lIdx}
                >
                  {parseInline(trimmed.slice(2))}
                </blockquote>
              );
            }

            return <p key={lIdx}>{parseInline(line)}</p>;
          })}
        </div>
      );
    });
  };

  // Structured Run resolution
  const resolvedRun: Run = useMemo(() => {
    if (message.run) {
      return message.run;
    }
    return buildRunForMessage(message.content, message.content, {
      mode: message.mode,
      reasoning: message.reasoning,
      wayId: userWay,
    });
  }, [message.run, message.content, message.mode, message.reasoning, userWay]);

  return (
    <article
      aria-label={`Message de ${isUser ? "vous" : "Idealy"}`}
      className={`py-3 px-4 md:px-6 transition-colors ${
        isUser
          ? "ml-auto max-w-[85%] md:max-w-[78%] flex flex-col items-end"
          : "mr-auto w-full max-w-full"
      }`}
      data-role={message.role}
    >
      {/* User Bubble with Prompt Actions (Copy + Pencil Edit) */}
      {isUser ? (
        <div className="group/user flex flex-col items-end gap-1.5 max-w-full">
          {/* Connector selections travel as metadata, not as slash commands or prompt text. */}
          {message.connectors && message.connectors.length > 0 && (
            <div
              aria-label={
                language === "en"
                  ? "Connectors used"
                  : language === "es"
                    ? "Conectores utilizados"
                    : "Connecteurs utilisés"
              }
              className="flex items-center justify-end gap-1.5 mb-1"
            >
              {message.connectors.map((connectorId) => {
                const connector = DEFAULT_CONNECTORS_CATALOG.find(
                  (item) => item.id === connectorId
                );
                const label = connector?.name ?? connectorId;
                return (
                  <span
                    aria-label={label}
                    className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)] text-[var(--dsw-alias-label-secondary)]"
                    data-connector-id={connectorId}
                    key={connectorId}
                    title={label}
                  >
                    {getConnectorBrandLogo(connectorId, "h-4 w-4", 16)}
                  </span>
                );
              })}
            </div>
          )}
          {/* Attachments preview */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 justify-end mb-1">
              {message.attachments.map((file) => (
                <div
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--dsw-specific-input-major)] border border-[var(--dsw-alias-border-l2)] text-xs text-[var(--dsw-alias-label-secondary)] shadow-sm"
                  key={file.id}
                >
                  <Paperclip className="w-3 h-3 text-[var(--idealy-teal-petrol)]" />
                  <span className="font-medium text-[var(--dsw-alias-label-primary)] truncate max-w-[140px]">
                    {file.name}
                  </span>
                  <span className="text-[10px]">
                    ({(file.size / 1024).toFixed(0)} Ko)
                  </span>
                </div>
              ))}
            </div>
          )}

          {isEditing ? (
            <div className="w-full max-w-2xl rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-3 space-y-2.5 shadow-md">
              <textarea
                autoFocus
                className="w-full min-h-[72px] max-h-[220px] bg-transparent text-sm resize-none focus:outline-none text-[var(--dsw-alias-label-primary)] leading-relaxed"
                onChange={(e) => setEditContent(e.target.value)}
                rows={3}
                value={editContent}
              />
              <div className="flex items-center justify-end gap-2 pt-1 border-t border-[var(--dsw-alias-border-l1)]">
                <button
                  className="px-3 py-1.5 text-xs rounded-lg text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
                  onClick={() => setIsEditing(false)}
                  type="button"
                >
                  {t("chat.cancelEdit")}
                </button>
                <button
                  className="px-3.5 py-1.5 text-xs rounded-lg bg-gradient-to-r from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] text-white font-medium hover:opacity-90 shadow-sm transition-opacity"
                  onClick={handleSaveAndSend}
                  type="button"
                >
                  {t("chat.replaceAndSend")}
                </button>
              </div>
            </div>
          ) : (
            <div className="relative group/bubble max-w-full">
              <div
                className="px-4 py-2.5 rounded-[var(--dsw-radius-xl)] bg-[var(--dsw-specific-bubble)] text-[var(--dsw-alias-label-primary)] text-sm md:text-[15px] leading-relaxed break-words shadow-sm border border-[var(--dsw-alias-border-l3)]/40"
                style={{
                  wordBreak: "break-word",
                }}
              >
                <div className="whitespace-pre-wrap">{message.content}</div>
              </div>

              {/* Actions sur le prompt utilisateur : Copier et Modifier (crayon) */}
              <div
                aria-label="Actions sur le prompt"
                className="opacity-0 group-hover/user:opacity-100 focus-within:opacity-100 transition-opacity absolute -bottom-7 right-0 flex items-center gap-1 bg-[var(--dsw-alias-bg-base)]/95 backdrop-blur-md px-1.5 py-0.5 rounded-lg border border-[var(--dsw-alias-border-l2)] shadow-xs z-10"
              >
                <button
                  aria-label={t("chat.editPrompt")}
                  className="focus-ring grid h-6 w-6 place-items-center rounded text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
                  onClick={handleStartEdit}
                  title={t("chat.editPrompt")}
                  type="button"
                >
                  <Pencil className="w-3 h-3" />
                </button>

                <button
                  aria-label={t("chat.copyPrompt")}
                  className="focus-ring grid h-6 w-6 place-items-center rounded text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
                  onClick={handleCopyMessage}
                  title={t("chat.copyPrompt")}
                  type="button"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-[var(--idealy-teal-petrol)]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 px-1">
            {variants.length > 1 && (
              <div className="inline-flex items-center gap-1 text-[11px] text-[var(--dsw-alias-label-tertiary)]">
                <button
                  aria-label="Version précédente"
                  className="p-0.5 rounded hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  disabled={variantIndex <= 0}
                  onClick={() => handleNavigateVariant(variantIndex - 1)}
                  type="button"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <span className="font-mono text-[10px]">
                  {variantIndex + 1} / {variants.length}
                </span>
                <button
                  aria-label="Version suivante"
                  className="p-0.5 rounded hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  disabled={variantIndex >= variants.length - 1}
                  onClick={() => handleNavigateVariant(variantIndex + 1)}
                  type="button"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}
            <span className="text-[10px] text-[var(--dsw-alias-label-tertiary)]">
              {timeFormatted}
            </span>
          </div>
        </div>
      ) : (
        /* Assistant Message : Scène avec Régie (RunStage) */
        <div className="space-y-4 max-w-3xl mx-auto py-1">
          {/* Moteur de Scène : En-têtes réelles, Portraits d'agents, Teintes exclusives, Réflexion typographique dans le fil */}
          <RunStage
            isStreaming={message.isPartial}
            renderFormattedContent={renderFormattedContent}
            run={resolvedRun}
          />

          {connectorActivities.length > 0 && (
            <div
              aria-label={
                language === "en"
                  ? "Connector actions"
                  : language === "es"
                    ? "Acciones de conectores"
                    : "Actions des connecteurs"
              }
              className="space-y-1.5"
            >
              {connectorActivities.map((activity) => {
                const connector = DEFAULT_CONNECTORS_CATALOG.find(
                  (item) => item.id === activity.connectorId
                );
                const connectorName =
                  connector?.name ?? activity.connectorId ?? "Connector";
                const toolLabels: Record<
                  string,
                  { fr: string; en: string; es: string }
                > = {
                  "github-list-repositories": {
                    fr: "Liste des dépôts",
                    en: "Repository list",
                    es: "Lista de repositorios",
                  },
                  "github-read-repository": {
                    fr: "Lecture du dépôt",
                    en: "Repository details",
                    es: "Detalles del repositorio",
                  },
                  "google-drive-list-drive-files": {
                    fr: "Recherche Drive",
                    en: "Drive file search",
                    es: "Búsqueda en Drive",
                  },
                  "google-drive-read-drive-metadata": {
                    fr: "Lecture des métadonnées",
                    en: "File metadata",
                    es: "Metadatos del archivo",
                  },
                  "vercel-list-projects": {
                    fr: "Liste des projets",
                    en: "Project list",
                    es: "Lista de proyectos",
                  },
                  "vercel-get-deployment": {
                    fr: "État du déploiement",
                    en: "Deployment status",
                    es: "Estado del despliegue",
                  },
                  "canva-list-designs": {
                    fr: "Liste des designs",
                    en: "Design list",
                    es: "Lista de diseños",
                  },
                  "canva-get-design": {
                    fr: "Lecture du design",
                    en: "Design details",
                    es: "Detalles del diseño",
                  },
                  "figma-read-file": {
                    fr: "Lecture du fichier",
                    en: "File details",
                    es: "Detalles del archivo",
                  },
                  "figma-export-assets": {
                    fr: "Export des éléments",
                    en: "Asset export",
                    es: "Exportación de recursos",
                  },
                  "notion-search-pages": {
                    fr: "Recherche de pages",
                    en: "Page search",
                    es: "Búsqueda de páginas",
                  },
                  "notion-read-page": {
                    fr: "Lecture de la page",
                    en: "Page details",
                    es: "Detalles de página",
                  },
                  "slack-list-channels": {
                    fr: "Liste des canaux",
                    en: "Channel list",
                    es: "Lista de canales",
                  },
                };
                const locale =
                  language === "en" || language === "es" ? language : "fr";
                const toolLabel = activity.toolId
                  ? (toolLabels[activity.toolId]?.[locale] ??
                    activity.toolId.replaceAll("-", " "))
                  : locale === "en"
                    ? "Connector action"
                    : locale === "es"
                      ? "Acción del conector"
                      : "Action du connecteur";
                const statusLabel =
                  activity.state === "input-available"
                    ? locale === "en"
                      ? "Running"
                      : locale === "es"
                        ? "En curso"
                        : "En cours"
                    : activity.state === "output-available"
                      ? locale === "en"
                        ? "Completed"
                        : locale === "es"
                          ? "Completado"
                          : "Terminé"
                      : locale === "en"
                        ? "Not completed"
                        : locale === "es"
                          ? "No completado"
                          : "Non terminée";
                return (
                  <div
                    className="flex items-center gap-2 rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)] px-3 py-2 text-xs text-[var(--dsw-alias-label-secondary)]"
                    key={activity.toolCallId}
                  >
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[var(--dsw-alias-bg-base)]">
                      {getConnectorBrandLogo(
                        activity.connectorId ?? "",
                        "h-4 w-4",
                        16
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium text-[var(--dsw-alias-label-primary)]">
                        {connectorName}
                      </span>
                      <span className="mx-1.5 text-[var(--dsw-alias-label-tertiary)]">
                        ·
                      </span>
                      {toolLabel}
                    </span>
                    <span
                      className={
                        activity.state === "output-error"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-[var(--dsw-alias-label-tertiary)]"
                      }
                    >
                      {activity.state === "output-available" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : activity.state === "output-error" ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        "…"
                      )}
                    </span>
                    <span className="shrink-0">{statusLabel}</span>
                  </div>
                );
              })}
            </div>
          )}

          {message.mission && (
            <MissionPlanCard messageId={message.id} mission={message.mission} />
          )}
          {((message.activities?.length ?? 0) > 0 ||
            (message.fileEvents?.length ?? 0) > 0 ||
            (message.subagents?.length ?? 0) > 0) && (
            <div className="mt-3">
              <AssistantActivity
                activities={message.activities?.filter((activity) => activity.kind !== "connectorAction")}
                fileEvents={message.fileEvents}
                isStreaming={
                  Boolean(message.isPartial) || message.mission?.status === "building"
                }
                subagents={message.subagents}
              />
            </div>
          )}

          {/* Interrupted status alert */}
          {message.status === "interrupted" && (
            <div className="mt-3 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/20">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>
                Réponse interrompue par l'utilisateur. Contenu partiel conservé.
              </span>
            </div>
          )}

          {/* Linked Artifact Deliverables: Single ProjectSummaryCard for code, individual badges for non-code */}
          {codeArtifacts.length > 0 && (
            <ProjectSummaryCard
              buildVerification={message.mission?.buildVerification}
              codeArtifacts={codeArtifacts}
              missionTitle={
                message.mission?.plan?.projectKind ||
                message.mission?.plan?.intention
              }
            />
          )}

          {nonCodeArtifacts.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {nonCodeArtifacts.map((art) => (
                <ArtifactCard artifact={art} key={art.id} />
              ))}
            </div>
          )}

          {/* Assistant Action Toolbar (Thumbs, Regenerate, Copy, Speech) - No harsh horizontal line */}
          {!message.isPartial && message.content && (
            <div className="flex items-center gap-1 sm:gap-2 pt-1 text-xs text-[var(--dsw-alias-label-tertiary)] mt-2">
              <button
                aria-label="Copier"
                className="grid min-h-[34px] min-w-[34px] place-items-center rounded-lg hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-all duration-150 active:scale-95"
                onClick={handleCopyMessage}
                title="Copier la réponse"
                type="button"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[var(--idealy-teal-petrol)]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                aria-label="Réponse utile"
                className={`grid min-h-[34px] min-w-[34px] place-items-center rounded-lg transition-all duration-150 active:scale-95 ${
                  feedback === "liked"
                    ? "text-[var(--idealy-teal-petrol)] bg-[var(--idealy-teal-bg)]"
                    : "hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                }`}
                onClick={() =>
                  setFeedback(feedback === "liked" ? null : "liked")
                }
                title="Bonne réponse"
                type="button"
              >
                <ThumbsUp className="w-3.5 h-3.5" />
              </button>

              <button
                aria-label="Réponse à améliorer"
                className={`grid min-h-[34px] min-w-[34px] place-items-center rounded-lg transition-all duration-150 active:scale-95 ${
                  feedback === "disliked"
                    ? "text-[var(--dsw-alias-state-error-primary)] bg-red-500/10"
                    : "hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                }`}
                onClick={() =>
                  setFeedback(feedback === "disliked" ? null : "disliked")
                }
                title="Réponse insatisfaisante"
                type="button"
              >
                <ThumbsDown className="w-3.5 h-3.5" />
              </button>

              <button
                aria-label={
                  speaking ? "Arrêter la lecture" : "Lire avec la voix Google"
                }
                className="grid min-h-[34px] min-w-[34px] place-items-center rounded-lg hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-all duration-150 active:scale-95"
                onClick={() => void toggleSpeech()}
                title={
                  speaking ? "Arrêter la lecture" : "Lire avec la voix Google"
                }
                type="button"
              >
                {speaking ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                aria-label={t("chat.regenerate")}
                className="grid min-h-[34px] min-w-[34px] place-items-center rounded-lg hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-all duration-150 active:scale-95"
                onClick={handleRegenerate}
                title={t("chat.regenerate")}
                type="button"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
};
