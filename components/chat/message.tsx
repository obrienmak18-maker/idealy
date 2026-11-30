"use client";
import type { UseChatHelpers } from "@ai-sdk/react";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { useCallback } from "react";
import { IdealyMark } from "@/components/branding/idealy-logo";
import type { Vote } from "@/lib/db/schema";
import { useTranslation } from "@/lib/i18n/provider";
import { alvinMessenger, voiesCatalog } from "@/lib/idealy/voies-catalog";
import { useGamificationStore } from "@/lib/stores/use-gamification-store";
import type { ChatMessage, IdealyChatToolActivity } from "@/lib/types";
import { cn, sanitizeText } from "@/lib/utils";
import { MessageContent, MessageResponse } from "../ai-elements/message";
import { Shimmer } from "../ai-elements/shimmer";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
  type ToolPart,
} from "../ai-elements/tool";
import { useDataStream } from "./data-stream-provider";
import { DocumentToolResult } from "./document";
import { DocumentPreview } from "./document-preview";
import { MessageActions } from "./message-actions";
import { MessageReasoning } from "./message-reasoning";
import {
  extractPlanOptionsFromText,
  PlanChoices,
  type PlanOption,
  textBeforePlanOptions,
} from "./plan-choices";
import { PreviewAttachment } from "./preview-attachment";
import { ToolActivityCard } from "./tool-activity-card";
import { Weather } from "./weather";

function WaitingText() {
  const { waitingStatus } = useDataStream();
  const { language } = useTranslation();
  const locale = language === "en" || language === "es" ? language : "fr";
  const fallbackText =
    locale === "en"
      ? "The squad is preparing the next step…"
      : locale === "es"
        ? "El equipo está preparando el siguiente paso…"
        : "L’escouade prépare la prochaine étape…";
  const waitingText = waitingStatus?.message ?? fallbackText;

  return (
    <div className="flex min-h-[calc(13px*1.65)] min-w-0 items-center text-[13px] leading-[1.65]">
      <Shimmer
        as="span"
        className="font-medium whitespace-normal break-words"
        duration={1}
      >
        {waitingText}
      </Shimmer>
    </div>
  );
}

function ToolApprovalActions({
  addToolApprovalResponse,
  approvalId,
}: {
  addToolApprovalResponse: UseChatHelpers<ChatMessage>["addToolApprovalResponse"];
  approvalId: string;
}) {
  const { t, language } = useTranslation();
  const denialReason = language.startsWith("en")
    ? "The user declined the weather lookup."
    : language.startsWith("es")
      ? "El usuario rechazó la consulta del tiempo."
      : "L’utilisateur a refusé la recherche météo.";
  const handleDeny = useCallback(() => {
    addToolApprovalResponse({
      approved: false,
      id: approvalId,
      reason: denialReason,
    });
  }, [addToolApprovalResponse, approvalId, denialReason]);

  const handleAllow = useCallback(() => {
    addToolApprovalResponse({
      approved: true,
      id: approvalId,
    });
  }, [addToolApprovalResponse, approvalId]);

  return (
    <div className="flex items-center justify-end gap-2 border-t px-4 py-3">
      <button
        className="rounded-md px-3 py-1.5 text-muted-foreground text-sm transition-colors hover:bg-muted hover:text-foreground"
        onClick={handleDeny}
        type="button"
      >
        {t("chat.toolApproval.deny", "Refuser")}
      </button>
      <button
        className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground text-sm transition-colors hover:bg-primary/90"
        onClick={handleAllow}
        type="button"
      >
        {t("chat.toolApproval.allow", "Autoriser")}
      </button>
    </div>
  );
}

function parseProgressiveSections(text: string): {
  conclusion: string | null;
  status: { fait?: string; reste?: string; attention?: string } | null;
  lineCount: number;
  isLong: boolean;
} {
  const lines = text.split("\n");
  const lineCount = lines.length;
  const isLong = text.length > 220 || lineCount > 4;

  let fait: string | undefined;
  let reste: string | undefined;
  let attention: string | undefined;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const faitMatch = line.match(
      /^(?:[-*•]\s*)?(?:✓\s*|\[x\]\s*)?(?:Fait|Ce qui a été fait|Done|Completed|Hecho|Completado)\s*:\s*(.+)$/i
    );
    if (faitMatch?.[1]) {
      fait = faitMatch[1].trim();
    }

    const resteMatch = line.match(
      /^(?:[-*•]\s*)?(?:⏳\s*|\[\s*\]\s*)?(?:Reste|Ce qui reste|Remaining|What's left|Pendiente|Por hacer)\s*:\s*(.+)$/i
    );
    if (resteMatch?.[1]) {
      reste = resteMatch[1].trim();
    }

    const attentionMatch = line.match(
      /^(?:[-*•]\s*)?(?:⚠️\s*|!\s*)?(?:Attention|Point d'attention|Points d'attention|Warning|Caution|Atención|Advertencia)\s*:\s*(.+)$/i
    );
    if (attentionMatch?.[1]) {
      attention = attentionMatch[1].trim();
    }
  }

  const hasStatus = Boolean(fait || reste || attention);

  let conclusion: string | null = null;
  const firstNonEmpty = lines.find((l) => l.trim().length > 0)?.trim();
  if (firstNonEmpty && isLong) {
    const cleanFirst = firstNonEmpty.replace(/^#+\s*/, "");
    conclusion =
      cleanFirst.length > 140 ? `${cleanFirst.slice(0, 137)}…` : cleanFirst;
  }

  return {
    conclusion,
    isLong,
    lineCount,
    status: hasStatus ? { attention, fait, reste } : null,
  };
}

function ProgressiveTextMessage({
  text,
  isAssistant,
  isLoading,
  onSelectPlanOption,
}: {
  text: string;
  isAssistant: boolean;
  isLoading: boolean;
  onSelectPlanOption?: (option: PlanOption) => void;
}) {
  const { language } = useTranslation();
  const locale = language === "en" || language === "es" ? language : "fr";
  const labels = {
    en: {
      attention: "Note:",
      collapse: "Collapse details",
      done: "Done:",
      expand: "Show details",
      remaining: "Remaining:",
      summary: "In summary:",
    },
    es: {
      attention: "Aviso:",
      collapse: "Contraer detalles",
      done: "Hecho:",
      expand: "Ver detalles",
      remaining: "Pendiente:",
      summary: "En resumen:",
    },
    fr: {
      attention: "Attention :",
      collapse: "Replier les détails",
      done: "Fait :",
      expand: "Afficher les détails",
      remaining: "Reste :",
      summary: "En résumé :",
    },
  }[locale];
  const planOptions = isAssistant ? extractPlanOptionsFromText(text) : null;
  const displayText = planOptions ? textBeforePlanOptions(text) : text;
  const { status } = parseProgressiveSections(displayText);

  const handleSelectPlanOption = useCallback(
    (option: PlanOption) => {
      onSelectPlanOption?.(option);
    },
    [onSelectPlanOption]
  );

  const shouldCollapse = false;

  return (
    <div className="w-full space-y-2">
      {displayText.trim().length > 0 && (
        <>
          <div
            className={cn("relative transition-[max-height] duration-200", {
              "max-h-[180px] overflow-hidden": shouldCollapse,
            })}
          >
            <MessageContent
              className={cn("text-[14px] leading-[1.75] md:text-[15px]", {
                "idealy-bubble-user w-fit max-w-[min(92%,68ch)] overflow-hidden break-words rounded-2xl rounded-bl-sm px-3.5 py-2.5 shadow-sm":
                  !isAssistant,
              })}
              data-testid="message-content"
            >
              <MessageResponse
                caret={isAssistant && isLoading ? "circle" : undefined}
                isAnimating={isAssistant && isLoading}
              >
                {sanitizeText(displayText)}
              </MessageResponse>
            </MessageContent>

            {shouldCollapse && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-background to-transparent" />
            )}
          </div>

          {isAssistant && status && (
            <div className="mt-2.5 rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs space-y-1.5">
              {status.fait && (
                <div className="flex items-start gap-2 text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-emerald-500 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {labels.done}{" "}
                    </span>
                    {status.fait}
                  </div>
                </div>
              )}
              {status.reste && (
                <div className="flex items-start gap-2 text-foreground/90">
                  <Clock className="size-3.5 text-amber-500 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {labels.remaining}{" "}
                    </span>
                    {status.reste}
                  </div>
                </div>
              )}
              {status.attention && (
                <div className="flex items-start gap-2 text-foreground/90">
                  <AlertTriangle className="size-3.5 text-rose-500 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      {labels.attention}{" "}
                    </span>
                    {status.attention}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ② Résultat / Plan d'action */}
      {planOptions && planOptions.length >= 2 && (
        <PlanChoices
          onSelectOption={handleSelectPlanOption}
          options={planOptions}
        />
      )}
    </div>
  );
}

const PurePreviewMessage = ({
  addToolApprovalResponse,
  chatId,
  message,
  vote,
  isLoading,
  setMessages: _setMessages,
  regenerate,
  isReadonly,
  requiresScrollPadding: _requiresScrollPadding,
  onEdit,
  isFirstAssistantMessage: _isFirstAssistantMessage = false,
  isAlvinRequested = false,
  requestedAgentName,
  onPlanSelection,
}: {
  addToolApprovalResponse: UseChatHelpers<ChatMessage>["addToolApprovalResponse"];
  chatId: string;
  message: ChatMessage;
  vote: Vote | undefined;
  isLoading: boolean;
  setMessages: UseChatHelpers<ChatMessage>["setMessages"];
  regenerate: UseChatHelpers<ChatMessage>["regenerate"];
  isReadonly: boolean;
  requiresScrollPadding: boolean;
  onEdit?: (message: ChatMessage) => void;
  isFirstAssistantMessage?: boolean;
  isAlvinRequested?: boolean;
  requestedAgentName?: string;
  onPlanSelection?: (option: PlanOption) => void;
}) => {
  const attachmentsFromMessage = message.parts.filter(
    (part) => part.type === "file"
  );

  useDataStream();

  const { t } = useTranslation();

  const { currentWay } = useGamificationStore();
  const activeWayData = currentWay ? voiesCatalog[currentWay] : null;
  const chiefAgent =
    activeWayData?.agents?.find((agent) => agent.isChief) ??
    activeWayData?.agents?.[0];

  // Alvin is the messenger who greets and clarifies requirements until the squad begins execution.
  // When tools (such as createDocument, plan, mission) are invoked, the squad chief takes over execution.
  const explicitlyRequestedAgent = requestedAgentName
    ? activeWayData?.agents.find((agent) => agent.name === requestedAgentName)
    : undefined;
  const hasExecutionArtifacts = message.parts?.some(
    (part) =>
      part.type.startsWith("tool-") ||
      part.type === "data-idealy-mission" ||
      part.type === "data-idealy-plan"
  );
  const activeAgent = isAlvinRequested
    ? alvinMessenger
    : (explicitlyRequestedAgent ??
      (hasExecutionArtifacts
        ? (chiefAgent ?? alvinMessenger)
        : alvinMessenger));
  const agentName = activeAgent.name;
  const agentRole = activeAgent.role;
  const agentAvatar = activeAgent.avatarUrl;

  const isUser = message.role === "user";
  const isAssistant = message.role === "assistant";

  const hasAnyContent = message.parts?.some(
    (part) =>
      (part.type === "text" && part.text?.trim().length > 0) ||
      (part.type === "reasoning" &&
        "text" in part &&
        part.text?.trim().length > 0) ||
      part.type.startsWith("tool-") ||
      part.type === "data-idealy-tool-activity"
  );
  const isThinking = isAssistant && isLoading && !hasAnyContent;

  const attachments = attachmentsFromMessage.length > 0 && (
    <div
      className="flex w-full flex-row justify-start gap-2"
      data-testid={"message-attachments"}
    >
      {attachmentsFromMessage.map((attachment) => (
        <PreviewAttachment
          attachment={{
            contentType: attachment.mediaType,
            name:
              attachment.filename ??
              ("name" in attachment && typeof attachment.name === "string"
                ? attachment.name
                : "Fichier"),
            url: attachment.url,
          }}
          key={attachment.url}
        />
      ))}
    </div>
  );

  const mergedReasoning = message.parts?.reduce(
    (acc, part) => {
      if (part.type === "reasoning" && part.text?.trim().length > 0) {
        return {
          isStreaming: "state" in part ? part.state === "streaming" : false,
          rendered: false,
          text: acc.text ? `${acc.text}\n\n${part.text}` : part.text,
        };
      }
      return acc;
    },
    { isStreaming: false, rendered: false, text: "" }
  ) ?? { isStreaming: false, rendered: false, text: "" };

  const parts = message.parts?.map((part, index) => {
    const { type } = part;
    const key = `message-${message.id}-part-${index}`;

    if (type === "reasoning") {
      if (!mergedReasoning.rendered && mergedReasoning.text) {
        mergedReasoning.rendered = true;
        return (
          <MessageReasoning
            isLoading={isLoading || mergedReasoning.isStreaming}
            key={key}
            reasoning={mergedReasoning.text}
          />
        );
      }
      return null;
    }

    if (type === "text") {
      return (
        <ProgressiveTextMessage
          isAssistant={isAssistant}
          isLoading={isLoading}
          key={key}
          onSelectPlanOption={onPlanSelection}
          text={part.text}
        />
      );
    }

    if (type === "data-idealy-tool-activity") {
      const dataPart = part as unknown as {
        data?: IdealyChatToolActivity;
        id?: string;
      };
      const activity = dataPart.data;
      if (
        !activity ||
        (activity.kind !== "webSearch" &&
          activity.kind !== "searchImages" &&
          activity.kind !== "generateImage" &&
          activity.kind !== "dispatchSubAgents" &&
          activity.kind !== "generateVideo" &&
          activity.kind !== "renderWidget")
      ) {
        return null;
      }
      return (
        <ToolActivityCard
          errorText={activity.errorText}
          input={activity.input}
          key={activity.toolCallId || dataPart.id || key}
          kind={activity.kind}
          output={activity.output}
          state={activity.state as ToolPart["state"]}
          toolCallId={activity.toolCallId || dataPart.id || key}
        />
      );
    }

    const activityTool =
      type === "tool-webSearch"
        ? "webSearch"
        : type === "tool-searchImages"
          ? "searchImages"
          : type === "tool-generateImage"
            ? "generateImage"
            : type === "tool-executeSandbox"
              ? "executeSandbox"
              : type === "tool-dispatchSubAgents"
                ? "dispatchSubAgents"
                : type === "tool-generateVideo"
                  ? "generateVideo"
                  : type === "tool-renderWidget"
                    ? "renderWidget"
                    : null;
    if (activityTool) {
      const activityPart = part as unknown as {
        toolCallId: string;
        state: ToolPart["state"];
        input?: unknown;
        output?: unknown;
        errorText?: string | null;
      };
      return (
        <ToolActivityCard
          errorText={activityPart.errorText}
          input={activityPart.input}
          key={activityPart.toolCallId || key}
          kind={activityTool}
          output={activityPart.output}
          state={activityPart.state}
          toolCallId={activityPart.toolCallId || key}
        />
      );
    }

    if (type === "tool-getWeather") {
      const { toolCallId, state } = part;
      const approvalId = (part as { approval?: { id: string } }).approval?.id;
      const isDenied =
        state === "output-denied" ||
        (state === "approval-responded" &&
          (part as { approval?: { approved?: boolean } }).approval?.approved ===
            false);
      const widthClass = "w-[min(100%,450px)]";

      if (state === "output-available") {
        return (
          <div className={widthClass} key={toolCallId}>
            <Weather weatherAtLocation={part.output} />
          </div>
        );
      }

      if (isDenied) {
        return (
          <div className={widthClass} key={toolCallId}>
            <Tool className="w-full" defaultOpen={false}>
              <ToolHeader state="output-denied" type="tool-getWeather" />
              <ToolContent>
                <div className="px-4 py-3 text-muted-foreground text-sm">
                  {t(
                    "chat.toolApproval.weatherDenied",
                    "Recherche météo refusée."
                  )}
                </div>
              </ToolContent>
            </Tool>
          </div>
        );
      }

      if (state === "approval-responded") {
        return (
          <div className={widthClass} key={toolCallId}>
            <Tool className="w-full" defaultOpen={false}>
              <ToolHeader state={state} type="tool-getWeather" />
              <ToolContent>
                <ToolInput input={part.input} />
              </ToolContent>
            </Tool>
          </div>
        );
      }

      return (
        <div className={widthClass} key={toolCallId}>
          <Tool
            className="w-full"
            defaultOpen={
              state === "approval-requested" ||
              state === "input-available" ||
              state === "input-streaming"
            }
          >
            <ToolHeader state={state} type="tool-getWeather" />
            <ToolContent>
              {(state === "input-available" ||
                state === "approval-requested") && (
                <ToolInput input={part.input} />
              )}
              {state === "approval-requested" && approvalId && (
                <ToolApprovalActions
                  addToolApprovalResponse={addToolApprovalResponse}
                  approvalId={approvalId}
                />
              )}
            </ToolContent>
          </Tool>
        </div>
      );
    }

    if (type === "tool-createDocument") {
      const { toolCallId } = part;

      if (
        part.output &&
        typeof part.output === "object" &&
        "error" in part.output
      ) {
        return (
          <div
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-500 dark:bg-red-950/50"
            key={toolCallId}
          >
            {t("chat.toolApproval.errorCreatingDocument", {
              error: String((part.output as { error?: unknown }).error),
            })}
          </div>
        );
      }

      return (
        <DocumentPreview
          isReadonly={isReadonly}
          key={toolCallId}
          result={
            part.output as React.ComponentProps<
              typeof DocumentPreview
            >["result"]
          }
        />
      );
    }

    if (type === "tool-updateDocument") {
      const { toolCallId } = part;

      if (part.output && "error" in part.output) {
        return (
          <div
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-500 dark:bg-red-950/50"
            key={toolCallId}
          >
            {t("chat.toolApproval.errorUpdatingDocument", {
              error: String(part.output.error),
            })}
          </div>
        );
      }

      return (
        <div className="relative" key={toolCallId}>
          <DocumentPreview
            args={{ ...part.output, isUpdate: true }}
            isReadonly={isReadonly}
            result={part.output}
          />
        </div>
      );
    }

    if (type === "tool-editDocument") {
      const { toolCallId } = part;
      if (
        part.output &&
        typeof part.output === "object" &&
        "error" in part.output
      ) {
        return (
          <div
            className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-xs text-destructive"
            key={toolCallId}
          >
            {String(part.output.error)}
          </div>
        );
      }
      return (
        <div className="relative" key={toolCallId}>
          <DocumentPreview
            args={
              part.output && typeof part.output === "object"
                ? { ...part.output, isUpdate: true }
                : { isUpdate: true }
            }
            isReadonly={isReadonly}
            result={part.output}
          />
        </div>
      );
    }

    if (type === "tool-requestSuggestions") {
      const { toolCallId, state } = part;

      return (
        <Tool
          className="w-[min(100%,450px)]"
          defaultOpen={
            state !== "output-available" &&
            state !== "output-denied" &&
            state !== "output-error"
          }
          key={toolCallId}
        >
          <ToolHeader state={state} type="tool-requestSuggestions" />
          <ToolContent>
            {state === "input-available" && <ToolInput input={part.input} />}
            {state === "output-available" && (
              <ToolOutput
                errorText={undefined}
                output={
                  "error" in part.output ? (
                    <div className="rounded border p-2 text-red-500">
                      Error: {String(part.output.error)}
                    </div>
                  ) : (
                    <DocumentToolResult
                      isReadonly={isReadonly}
                      result={part.output}
                      type="request-suggestions"
                    />
                  )
                }
              />
            )}
          </ToolContent>
        </Tool>
      );
    }

    return null;
  });

  const handleEdit = useCallback(() => {
    onEdit?.(message);
  }, [onEdit, message]);

  const handleRetry = useCallback(() => {
    regenerate?.();
  }, [regenerate]);

  const actions = !isReadonly && (
    <MessageActions
      chatId={chatId}
      isLoading={isLoading}
      key={`action-${message.id}`}
      message={message}
      onEdit={onEdit ? handleEdit : undefined}
      onRetry={isAssistant ? handleRetry : undefined}
      vote={vote}
    />
  );

  const content = isThinking ? (
    <WaitingText />
  ) : (
    <>
      {attachments}
      {parts}
      {actions}
    </>
  );

  return (
    <div
      className={cn(
        "group/message w-full",
        !isAssistant && "animate-[fade-up_0.25s_cubic-bezier(0.22,1,0.36,1)]"
      )}
      data-role={message.role}
      data-testid={`message-${message.role}`}
    >
      <div
        className={cn(
          isUser
            ? "flex w-full flex-col items-start gap-2"
            : "flex items-start gap-3"
        )}
      >
        {isAssistant ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {/* Affichage agent : avatar officiel et nom de la Voie active */}
            <div className="flex items-center gap-2 pt-0.5 flex-wrap">
              <div className="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-sky-500/20 to-violet-500/20 ring-1 ring-sky-400/30">
                {agentAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    alt={agentName}
                    className="size-full object-cover"
                    src={agentAvatar}
                  />
                ) : (
                  <IdealyMark className="size-3.5" size={14} />
                )}
              </div>
              <span className="text-[13px] font-semibold tracking-tight text-foreground/90">
                {agentName}
              </span>
              <span className="rounded-full bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {agentRole}
              </span>
            </div>
            {/* Le texte coule directement sur le fond de l'interface, sans bulle fermée ni bordure artificielle */}
            <div className="min-w-0 flex-1 text-foreground/95">{content}</div>
          </div>
        ) : (
          content
        )}
      </div>
    </div>
  );
};

export const PreviewMessage = PurePreviewMessage;

export const ThinkingMessage = ({
  agentName = alvinMessenger.name,
  agentAvatar = alvinMessenger.avatarUrl,
}: {
  agentName?: string;
  agentAvatar?: string;
} = {}) => {
  return (
    <div
      className="group/message w-full"
      data-role="assistant"
      data-testid="message-assistant-loading"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-[calc(13px*1.65)] shrink-0 items-center">
          <div className="relative flex size-7 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-sky-500/20 to-violet-500/20 ring-1 ring-sky-400/30 animate-pulse">
            {agentAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt={agentName}
                className="size-full object-cover"
                src={agentAvatar}
              />
            ) : (
              <IdealyMark className="size-4" size={16} />
            )}
          </div>
        </div>

        <WaitingText />
      </div>
    </div>
  );
};
