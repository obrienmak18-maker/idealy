/** Local geo/IP helpers — no dependency on @vercel/functions */
function ipAddress(req: Request): string | undefined {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    undefined
  );
}
function geolocation(req: Request) {
  return {
    city:
      req.headers.get("x-vercel-ip-city") ??
      req.headers.get("cf-ipcity") ??
      null,
    country:
      req.headers.get("x-vercel-ip-country") ??
      req.headers.get("cf-ipcountry") ??
      null,
    latitude: req.headers.get("x-vercel-ip-latitude") ?? null,
    longitude: req.headers.get("x-vercel-ip-longitude") ?? null,
  };
}

import type { UIMessage } from "ai";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  isStepCount,
  streamText,
} from "ai";
import { checkBotId } from "botid/server";
import { after } from "next/server";
import { createResumableStreamContext } from "resumable-stream";
import type { UserType } from "@/app/(auth)/auth";
import { entitlementsByUserType } from "@/lib/ai/entitlements";
import { createFailoverUIStream } from "@/lib/ai/failover";
import { getGreetingReply, isSimpleGreeting } from "@/lib/ai/greeting-handler";
import { readIdealyEdgeStream } from "@/lib/ai/idealy-edge-stream";
import {
  chatModels,
  DEFAULT_CHAT_MODEL,
  getCapabilities,
  getModelAvailability,
} from "@/lib/ai/models";
import { type RequestHints, systemPrompt } from "@/lib/ai/prompts";
import { getLanguageModel } from "@/lib/ai/providers";
import { createDocument } from "@/lib/ai/tools/create-document";
import { dispatchSubAgents } from "@/lib/ai/tools/dispatch-subagents";
import { editDocument } from "@/lib/ai/tools/edit-document";
import { executeSandbox } from "@/lib/ai/tools/execute-sandbox";
import { generateImage } from "@/lib/ai/tools/generate-image";
import { generateVideo } from "@/lib/ai/tools/generate-video";
import { getWeather } from "@/lib/ai/tools/get-weather";
import { renderWidget } from "@/lib/ai/tools/render-widget";
import { requestSuggestions } from "@/lib/ai/tools/request-suggestions";
import { searchImages } from "@/lib/ai/tools/search-images";
import { updateDocument } from "@/lib/ai/tools/update-document";
import { webSearch } from "@/lib/ai/tools/web-search";
import { getSafeSession, getSafeToken } from "@/lib/auth/session-token";
import { injectFreeIdealyBadge } from "@/lib/branding/free-badge";
import {
  isDevelopmentEnvironment,
  isProductionEnvironment,
} from "@/lib/constants";
import {
  createStreamId,
  deleteChatById,
  deleteMessagesByChatIdAfterTimestamp,
  getChatById,
  getMessageById,
  getMessageCountByUserId,
  getMessagesByChatId,
  saveChat,
  saveMessages,
  updateChatTitleById,
  updateMessage,
} from "@/lib/db/queries";
import type { DBMessage } from "@/lib/db/schema";
import { ChatbotError } from "@/lib/errors";
import {
  getMissionAgentRoster,
  normalizeMissionWay,
} from "@/lib/idealy/agent-personas";
import {
  classifyIdealyIntent,
  createIdealyMission,
  createIdealyMissionPlan,
  updateIdealyMission,
} from "@/lib/idealy/backend-adapter";
import { getIdealyAiFunctionUrl } from "@/lib/idealy/config";
import { getConnectorDefinition } from "@/lib/idealy/connectors";
import {
  type DesignSpecification,
  designSpecificationToPrompt,
} from "@/lib/idealy/design-engine";
import { type IdealyRoute, routeIdealyRequest } from "@/lib/idealy/routing";
import {
  commitFreeGeneration,
  FREE_QUOTA_EXCEEDED_MESSAGE,
  refundFreeGeneration,
  reserveFreeGeneration,
} from "@/lib/idealy/free-quota";
import { checkIpRateLimit } from "@/lib/ratelimit";
import type {
  ChatMessage,
  IdealyChatToolActivity,
  WaitingStatusData,
} from "@/lib/types";
import { convertToUIMessages, generateUUID } from "@/lib/utils";
import { generateTitleFromUserMessage } from "../../actions";
import { type PostRequestBody, postRequestBodySchema } from "./schema";

export const maxDuration = 300;

function shouldUseIdealyEdgeProvider() {
  return process.env.IDEALY_AI_PROVIDER === "supabase-function";
}

type ConnectorFallbackToolName = "webSearch" | "generateImage" | "searchImages";

function getConnectorFallbackToolNames(
  connectors: string[]
): ConnectorFallbackToolName[] {
  const names: ConnectorFallbackToolName[] = [];
  if (
    connectors.includes("exa") &&
    (process.env.EXA_API_KEY?.trim() ||
      process.env.EXA_AI_API_KEY?.trim() ||
      process.env.EXA_AI_API_kEY?.trim())
  ) {
    names.push("webSearch");
  }
  if (
    connectors.includes("fal") &&
    (process.env.FAL_KEY?.trim() ||
      process.env.FAL_AI_API_KEY?.trim() ||
      process.env.FAL_API_KEY?.trim())
  ) {
    names.push("generateImage");
  }
  if (connectors.includes("pexels") && process.env.PEXELS_API_KEY?.trim()) {
    names.push("searchImages");
  }
  return names;
}

function localizeChatStreamError(
  detail: string,
  language?: string | null
): string {
  const locale = (language ?? "en").toLowerCase();
  const isEn = locale.startsWith("en");
  const isEs = locale.startsWith("es");

  if (
    detail.includes("Aucun fournisseur IA direct n’est configuré côté Supabase")
  ) {
    if (isEn) {
      return "Idealy's AI provider is not configured on the server. Configure a direct provider key in Supabase Edge Functions.";
    }
    if (isEs) {
      return "El proveedor de IA de Idealy no está configurado en el servidor. Configura una clave de proveedor directo en Supabase Edge Functions.";
    }
    return "Le moteur IA d’Idealy n’a aucune clé de fournisseur direct configurée côté Supabase. Configurez une clé dans les secrets des Edge Functions.";
  }

  if (
    detail.includes(
      "AI Gateway requires a valid credit card on file to service requests"
    )
  ) {
    return isEn
      ? "The AI gateway is unavailable for this request. Check the configured provider and try again."
      : isEs
        ? "La pasarela de IA no está disponible para esta solicitud. Verifica el proveedor configurado e inténtalo de nuevo."
        : "Le moteur IA est indisponible pour cette requête. Aucune carte Vercel AI Gateway n’est nécessaire : vérifiez la configuration du fournisseur direct, puis réessayez.";
  }

  if (
    /AI_PROVIDER_NOT_CONFIGURED|Aucun fournisseur IA direct n’est configuré/i.test(
      detail
    )
  ) {
    return isEn
      ? "No usable AI provider is configured on the server."
      : isEs
        ? "No hay ningún proveedor de IA utilizable configurado en el servidor."
        : "Aucun fournisseur IA utilisable n’est configuré côté serveur.";
  }

  if (
    /CHIEF_INVALID_PLAN|INVALID_MISSION_PLAN|plan de mission invalide/i.test(
      detail
    )
  ) {
    return isEn
      ? "The planner returned an incomplete plan. Retry with a clearer scope; no build was marked complete."
      : isEs
        ? "El planificador devolvió un plan incompleto. Reintenta con un alcance más preciso; no se marcó ninguna compilación como completada."
        : "Le moteur a renvoyé un plan incomplet. Relancez la demande avec un périmètre plus précis ; aucun build n’a été déclaré terminé.";
  }

  if (
    /BUILDER_WORKSPACE_FAILED|WORKSPACE_BUILD_FAILED|no valid files|invalid workspace frame/i.test(
      detail
    )
  ) {
    return isEn
      ? "Generation did not produce usable files. Retry with a more focused initial scope."
      : isEs
        ? "La generación no produjo archivos utilizables. Inténtalo de nuevo con un alcance inicial más específico."
        : "La génération n’a pas produit de fichiers exploitables. Le workspace n’est pas validé ; réessayez avec une première version plus ciblée.";
  }

  if (
    /AGENT_UPSTREAM_401|AGENT_UPSTREAM_403|API key not configured|BYOK_NOT_CONFIGURED/i.test(
      detail
    )
  ) {
    return isEn
      ? "The AI provider rejected the request. Verify server API keys and permissions."
      : isEs
        ? "El proveedor de IA rechazó la solicitud. Verifica las claves y permisos del servidor."
        : "Le fournisseur IA a refusé la requête. Vérifiez les clés et autorisations du fournisseur côté serveur.";
  }

  if (/402|insufficient.*credit|credit balance/i.test(detail)) {
    return isEn
      ? "The selected AI provider reported insufficient credits and no fallback succeeded. Check your provider keys."
      : isEs
        ? "El proveedor seleccionado no tiene créditos suficientes y ningún respaldo respondió. Revisa las claves."
        : "Le fournisseur sélectionné n’a pas assez de crédits et aucun secours n’a répondu. Vérifiez vos clés fournisseur.";
  }

  if (/AGENT_UPSTREAM_429|rate.?limit|quota/i.test(detail)) {
    return isEn
      ? "The AI provider reached its rate limit or quota. Please wait a moment and try again."
      : isEs
        ? "El proveedor de IA alcanzó su límite o cuota. Espera un momento e inténtalo de nuevo."
        : "Le fournisseur IA a atteint sa limite de requêtes ou de quota. Attendez un peu ou vérifiez le quota du fournisseur.";
  }

  return isEn
    ? "The AI request failed before completing. Check the server logs for the exact step and retry."
    : isEs
      ? "La solicitud de IA falló antes de completarse. Revisa los registros del servidor y vuelve a intentarlo."
      : "La requête IA a échoué avant d’aboutir. Consultez les journaux du serveur pour identifier l’étape exacte, puis réessayez.";
}

async function getSupabaseAccessToken(request: Request) {
  try {
    const token = await getSafeToken(request);
    if (typeof token?.supabaseAccessToken === "string") {
      return token.supabaseAccessToken;
    }
  } catch {
    // Session token extraction fallback
  }
  // Never fall back to an anonymous/public key: the Edge path requires
  // an authenticated Supabase access token and must fail closed.
  return null;
}

function getTextFromMessageParts(message: ChatMessage | undefined) {
  return (
    message?.parts
      ?.map((part) => {
        if (part.type === "text") {
          return part.text;
        }
        if (part.type !== "file") {
          return null;
        }

        const filename =
          "filename" in part && typeof part.filename === "string"
            ? part.filename
            : "Fichier sans nom";
        const mediaType =
          "mediaType" in part && typeof part.mediaType === "string"
            ? part.mediaType
            : "type inconnu";
        return `[Fichier joint : ${JSON.stringify(filename)} (${JSON.stringify(mediaType)}). Le contenu binaire de cette pièce jointe n’est pas transmis au moteur Idealy dans ce parcours.]`;
      })
      .filter((part): part is string => typeof part === "string")
      .join("\n")
      .trim() ?? ""
  );
}

function getIdealyPrompt(messages: ChatMessage[]) {
  return messages
    .slice(-12)
    .map((currentMessage) => {
      const text = getTextFromMessageParts(currentMessage);
      return text ? `${currentMessage.role.toUpperCase()}:\n${text}` : null;
    })
    .filter(Boolean)
    .join("\n\n");
}

function getStoredUserMessageText(message: DBMessage): string {
  if (!Array.isArray(message.parts)) {
    return "";
  }
  return message.parts
    .flatMap((part) => {
      if (!part || typeof part !== "object") {
        return [];
      }
      const value = part as { text?: unknown; type?: unknown };
      return value.type === "text" && typeof value.text === "string"
        ? [value.text]
        : [];
    })
    .join("")
    .trim();
}

function getUserWayFromRequest(
  request: Request,
  fallback?: string | null
): string | null {
  const header = request.headers.get("x-idealy-user-way");
  if (header?.trim()) {
    return header.trim();
  }
  if (fallback?.trim()) {
    return fallback.trim();
  }
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  const match = cookieHeader.match(/(?:^|;\s*)idealy_user_way=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getUserToneFromRequest(
  request: Request,
  fallback?: string | null
): string | null {
  const header = request.headers.get("x-idealy-user-tone");
  if (header?.trim()) {
    return header.trim();
  }
  if (fallback?.trim()) {
    return fallback.trim();
  }
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  const match = cookieHeader.match(/(?:^|;\s*)idealy_user_tone=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getUserDisplayNameFromRequest(
  request: Request,
  fallback?: string | null
): string | null {
  const header = request.headers.get("x-idealy-user-name");
  if (header?.trim()) {
    return header.trim();
  }
  if (fallback?.trim()) {
    return fallback.trim();
  }
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  const match = cookieHeader.match(/(?:^|;\s*)idealy_user_name=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getUserLanguageFromRequest(
  request: Request,
  fallback?: string | null
): string | null {
  const header = request.headers.get("x-idealy-language");
  if (header?.trim()) {
    return header.trim();
  }
  if (fallback?.trim()) {
    return fallback.trim();
  }
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  const match = cookieHeader.match(
    /(?:^|;\s*)(?:idealy_lang|NEXT_LOCALE)=([^;]*)/
  );
  return match ? decodeURIComponent(match[1]) : null;
}

type WaitingMessageKey =
  | "connecting"
  | "preparing"
  | "thinking"
  | "analyzing"
  | "creating"
  | "planning"
  | "modelSlow";

function getChatWaitingMessage(
  language: string | null | undefined,
  key: WaitingMessageKey,
  modelName?: string
) {
  const locale = language?.toLowerCase().startsWith("fr")
    ? "fr"
    : language?.toLowerCase().startsWith("es")
      ? "es"
      : "en";
  if (key === "modelSlow") {
    return locale === "en"
      ? `${modelName || "The model"} is taking a little longer than usual…`
      : locale === "es"
        ? `${modelName || "El modelo"} está tardando un poco más de lo habitual…`
        : `${modelName || "Le modèle"} met un peu plus de temps que prévu…`;
  }
  const messages = {
    en: {
      analyzing: "Analyzing your mission…",
      connecting: "Connecting to AI…",
      creating: "Creating the mission workspace…",
      planning: "Planning the build…",
      preparing: "Preparing the response…",
      thinking: "Thinking…",
    },
    es: {
      analyzing: "Analizando tu misión…",
      connecting: "Conectando con la IA…",
      creating: "Creando el espacio de la misión…",
      planning: "Planificando la construcción…",
      preparing: "Preparando la respuesta…",
      thinking: "Pensando…",
    },
    fr: {
      analyzing: "Analyse de votre mission…",
      connecting: "Connexion à l’IA…",
      creating: "Création de l’espace de mission…",
      planning: "Planification de la construction…",
      preparing: "Préparation de la réponse…",
      thinking: "L’IA réfléchit…",
    },
  } as const;
  return messages[locale][key];
}

function selectedAgentsInstruction(
  agentNames: string[],
  language: string | null | undefined
) {
  if (!agentNames.length) {
    return "";
  }
  const selected = agentNames.map((name) => `@${name}`).join(", ");
  const locale = language?.toLowerCase().startsWith("fr")
    ? "fr"
    : language?.toLowerCase().startsWith("es")
      ? "es"
      : "en";

  if (locale === "fr") {
    return agentNames.length === 1
      ? `\n\nL’utilisateur a désigné ${selected} comme spécialiste principal. Tiens compte de son expertise. Ne prétends pas qu’un autre agent a travaillé sans résultat réel de l’orchestration.`
      : `\n\nL’utilisateur a choisi ces spécialistes pour cette demande : ${selected}. Pour un travail complexe, répartis leur travail dans un seul appel réel à dispatchSubAgents et attribue une tâche distincte à chacun. Pour une demande simple, réponds directement en tenant compte de leurs spécialités. N’annonce que les tâches, progrès et résultats réellement renvoyés par les outils. N’expose pas de raisonnement privé ; montre plutôt un plan bref, les actions vérifiables et le résultat.`;
  }
  if (locale === "es") {
    return agentNames.length === 1
      ? `\n\nEl usuario eligió a ${selected} como especialista principal. Ten en cuenta su especialidad y no afirmes que otro agente trabajó sin un resultado real de la orquestación.`
      : `\n\nEl usuario eligió a estos especialistas para esta solicitud: ${selected}. En una tarea compleja, reparte su trabajo en una sola llamada real a dispatchSubAgents y asigna una tarea distinta a cada uno. Para una solicitud sencilla, responde directamente teniendo en cuenta sus especialidades. Comunica solo tareas, avances y resultados que hayan devuelto las herramientas. No reveles razonamiento privado; muestra un plan breve, acciones verificables y el resultado.`;
  }
  return agentNames.length === 1
    ? `\n\nThe user selected ${selected} as the primary specialist. Use that expertise. Do not claim another agent worked without a real orchestration result.`
    : `\n\nThe user selected these specialists for this request: ${selected}. For complex work, assign each selected specialist a distinct task in one real dispatchSubAgents call. For a simple request, answer directly while respecting their specialties. Report only tasks, progress, and results returned by tools. Do not reveal private chain-of-thought; show a concise plan, verifiable actions, and the result.`;
}

async function streamIdealyEdgeResponse({
  dataStream,
  idempotencyKey,
  intentCategory,
  messages,
  missionId,
  designSpecification,
  request,
  userWay,
  userTone,
  userDisplayName,
  language,
  requestedAgent,
  requestedAgents,
  connectors,
  provider,
  model,
}: {
  dataStream: Parameters<
    Parameters<typeof createUIMessageStream>[0]["execute"]
  >[0]["writer"];
  idempotencyKey: string;
  intentCategory: "CONVERSATION" | "IDEATION" | "EXECUTION";
  messages: ChatMessage[];
  missionId?: string;
  designSpecification?: DesignSpecification;
  request: Request;
  userWay?: string | null;
  userTone?: string | null;
  userDisplayName?: string | null;
  language?: string | null;
  requestedAgent?: string | null;
  requestedAgents?: string[];
  connectors?: string[];
  provider?: string;
  model?: string;
}) {
  const supabaseAccessToken = await getSupabaseAccessToken(request);
  if (!supabaseAccessToken) {
    throw new Error(
      "La session Supabase n’est pas disponible. Reconnectez-vous pour continuer."
    );
  }

  const response = await fetch(getIdealyAiFunctionUrl(), {
    body: JSON.stringify({
      idempotencyKey,
      intentCategory,
      ...(missionId ? { missionId, workspaceStream: true } : {}),
      maxTokens: missionId ? 32_000 : 8000,
      mode: "auto",
      ...(provider ? { provider } : {}),
      ...(model ? { model } : {}),
      connectors: connectors ?? [],
      language: language ?? "en",
      prompt: getIdealyPrompt(messages),
      stream: true,
      systemPrompt: `${systemPrompt({
        language,
        requestHints: {
          city: undefined,
          country: undefined,
          latitude: undefined,
          longitude: undefined,
        },
        supportsTools: false,
        userDisplayName,
        userTone,
        userWay,
      })}${designSpecification ? `\n\n${designSpecificationToPrompt(designSpecification)}` : ""}${selectedAgentsInstruction(requestedAgents ?? (requestedAgent ? [requestedAgent] : []), language)}`,
    }),
    headers: {
      Authorization: `Bearer ${supabaseAccessToken}`,
      ...(process.env.SUPABASE_ANON_KEY
        ? { apikey: process.env.SUPABASE_ANON_KEY }
        : {}),
      "Content-Type": "application/json",
      "x-client-info": "idealy-next-chat",
    },
    method: "POST",
    signal: request.signal,
  });

  if (!response.ok || !response.body) {
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(
      payload?.error ?? `Le backend Idealy a répondu ${response.status}.`
    );
  }

  const assistantId = generateId();
  let reasoningId: string | null = null;
  let reasoningStarted = false;
  let textStarted = false;

  const endReasoning = () => {
    if (reasoningStarted && reasoningId) {
      dataStream.write({ id: reasoningId, type: "reasoning-end" });
      reasoningStarted = false;
    }
  };

  for await (const event of readIdealyEdgeStream(response)) {
    if (event.kind === "reasoning") {
      if (!reasoningStarted) {
        reasoningId = generateId();
        dataStream.write({ id: reasoningId, type: "reasoning-start" });
        reasoningStarted = true;
      }
      dataStream.write({
        delta: event.text,
        id: reasoningId as string,
        type: "reasoning-delta",
      });
      continue;
    }

    if (event.kind === "text") {
      endReasoning();
      if (!textStarted) {
        dataStream.write({ id: assistantId, type: "text-start" });
        textStarted = true;
      }
      dataStream.write({
        delta: event.text,
        id: assistantId,
        type: "text-delta",
      });
      continue;
    }

    if (event.kind === "tool-activity") {
      dataStream.write({
        data: event.activity as IdealyChatToolActivity,
        id: String(event.activity.toolCallId),
        type: "data-idealy-tool-activity",
      });
      continue;
    }

    dataStream.write({
      data: event.event as never,
      type: "data-idealy-file-event",
    });
  }

  endReasoning();
  if (textStarted) {
    dataStream.write({ id: assistantId, type: "text-end" });
  }
}

const HEALTH_CHECK_DELAY_MS = 9000;

function isModelStreamActivity(chunk: { type: string }) {
  return !["start", "start-step", "finish-step", "finish", "raw"].includes(
    chunk.type
  );
}

function getStreamContext() {
  try {
    return createResumableStreamContext({ waitUntil: after });
  } catch {
    return null;
  }
}

function waitForDemoChunk(signal: AbortSignal, delayMs: number) {
  return new Promise<boolean>((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      resolve(false);
    };

    timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(!signal.aborted);
    }, delayMs);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

const PLACEHOLDER_CHAT_TITLES = new Set([
  "nouvelle discussion",
  "new chat",
  "nueva conversación",
  "nueva conversacion",
]);

function getDefaultChatTitle(language?: string | null): string {
  const normalized = language?.toLowerCase() ?? "";
  if (normalized.startsWith("en")) return "New chat";
  if (normalized.startsWith("es")) return "Nueva conversación";
  return "Nouvelle discussion";
}

function isPlaceholderChatTitle(title?: string | null): boolean {
  const normalized = title?.trim().toLowerCase() ?? "";
  return !normalized || PLACEHOLDER_CHAT_TITLES.has(normalized);
}

function getFallbackChatTitle(
  prompt: string,
  language?: string | null
): string {
  const cleaned = prompt
    .replace(/@[A-Za-z0-9_-]{2,40}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) {
    return getDefaultChatTitle(language);
  }
  return cleaned.length > 64 ? `${cleaned.slice(0, 61).trimEnd()}…` : cleaned;
}

export { getStreamContext };

export async function POST(request: Request) {
  let requestBody: PostRequestBody;

  try {
    const json = await request.json();
    requestBody =
      process.env.DEMO_MODE === "true" && isDevelopmentEnvironment
        ? (json as PostRequestBody)
        : postRequestBodySchema.parse(json);
  } catch {
    return new ChatbotError("bad_request:api").toResponse();
  }

  try {
    const { id, message, messages, selectedVisibilityType } = requestBody;

    if (process.env.DEMO_MODE === "true" && isDevelopmentEnvironment) {
      const lastUserPrompt =
        message?.role === "user" ? getTextFromMessageParts(message).trim() : "";
      const demoLanguage =
        getUserLanguageFromRequest(request, requestBody.selectedLanguage) ??
        "en";
      const demoWay = getUserWayFromRequest(request, requestBody.selectedWay);
      const demoTone = getUserToneFromRequest(
        request,
        requestBody.selectedTone
      );
      const demoDisplayName = getUserDisplayNameFromRequest(
        request,
        requestBody.selectedUserName
      );
      const demoRoster = getMissionAgentRoster(demoWay);
      const demoStructuredAgents: string[] = Array.isArray(requestBody?.agents)
        ? requestBody.agents
        : [];
      const demoHeaderAgents = (request.headers.get("x-idealy-agents") ?? "")
        .split(",")
        .map((s: string) => s.trim())
        .filter(Boolean);
      const demoMentioned =
        lastUserPrompt.match(/(?:^|\s)@([A-Za-z0-9_-]{2,40})/)?.[1] ?? null;
      const demoRequestedAgent =
        [
          ...demoStructuredAgents,
          ...demoHeaderAgents,
          ...(demoMentioned ? [demoMentioned] : []),
        ]
          .map(
            (candidate) =>
              demoRoster.find(
                (agent) => agent.name.toLowerCase() === candidate.toLowerCase()
              )?.name
          )
          .find((name): name is string => !!name) ?? null;

      if (isSimpleGreeting(lastUserPrompt)) {
        const demoStream = createUIMessageStream({
          execute: async ({ writer }) => {
            const textId = generateId();
            const reply = getGreetingReply({
              agentName: demoRequestedAgent,
              displayName: demoDisplayName,
              language: demoLanguage,
              tone: demoTone,
              way: demoWay,
            });
            writer.write({ id: textId, type: "text-start" });
            writer.write({ delta: reply, id: textId, type: "text-delta" });
            writer.write({ id: textId, type: "text-end" });
            writer.write({ data: true, type: "data-finish" });
          },
        });
        return createUIMessageStreamResponse({ stream: demoStream });
      }

      const demoTitle = getFallbackChatTitle(lastUserPrompt, demoLanguage);

      const demoText = demoLanguage.startsWith("fr")
        ? "J’ai compris votre idée. En mode démonstration, les agents Idealy prennent le relais : l’Architecte structure la mission, le Builder prépare le premier écran et le Reviewer vérifie la cohérence. L’aperçu s’ouvre dans l’espace de création."
        : demoLanguage.startsWith("es")
          ? "He entendido tu idea. En el modo de demostración, los agentes de Idealy coordinan el trabajo: el Arquitecto estructura la misión, el Builder prepara la primera pantalla y el Reviewer comprueba la coherencia. La vista previa se abre en el espacio de creación."
          : "I understand your idea. In demo mode, Idealy agents coordinate the work: the Architect structures the mission, the Builder prepares the first screen, and the Reviewer checks consistency. The preview opens in the creation workspace.";
      const demoCode = `import React from "react";\n\nexport default function MissionWorkspace() {\n  return (\n    <main className="min-h-screen bg-slate-950 px-6 py-12 text-slate-100 md:px-12">\n      <div className="mx-auto max-w-5xl">\n        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-300">Idealy / Build complete</p>\n        <h1 className="mt-6 max-w-3xl text-5xl font-semibold tracking-tight md:text-7xl">Turn one clear idea into a beautiful product.</h1>\n        <p className="mt-6 max-w-2xl text-base leading-7 text-slate-300 md:text-lg">A focused workspace for shaping the experience, validating the details, and moving from concept to launch.</p>\n        <div className="mt-14 h-px w-full bg-gradient-to-r from-sky-400/70 via-violet-400/40 to-transparent" />\n        <div className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-sm text-slate-400">\n          <span><strong className="text-slate-100">Product direction</strong> defined</span>\n          <span><strong className="text-slate-100">Interface system</strong> ready</span>\n          <span><strong className="text-slate-100">Launch checklist</strong> 4 items left</span>\n        </div>\n      </div>\n    </main>\n  );\n}`;
      const demoChunkDelayMs = process.env.PLAYWRIGHT ? 250 : 60;
      const demoPreview = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Idealy workspace</title><style>*{box-sizing:border-box}body{margin:0;background:#020617;color:#f8fafc;font-family:Inter,system-ui,sans-serif}main{min-height:100vh;padding:48px 7vw;background:radial-gradient(circle at 12% 8%,#0ea5e933,transparent 32%),radial-gradient(circle at 86% 90%,#8b5cf633,transparent 36%),#020617}.eyebrow{font-size:11px;font-weight:700;letter-spacing:.24em;text-transform:uppercase;color:#7dd3fc}.wrap{max-width:1120px;margin:auto}.hero{max-width:900px}.hero h1{font-size:clamp(42px,7vw,88px);line-height:1.02;letter-spacing:-.06em;margin:26px 0 0}.hero p{max-width:680px;margin:26px 0 0;color:#cbd5e1;font-size:clamp(15px,2vw,19px);line-height:1.7}.rule{height:1px;margin-top:72px;background:linear-gradient(90deg,#38bdf8b3,#a78bfa66,transparent)}.meta{display:flex;flex-wrap:wrap;gap:12px 38px;margin-top:22px;color:#94a3b8;font-size:13px}.meta strong{color:#f8fafc;font-weight:600}@media(max-width:760px){main{padding:32px 22px}.hero h1{font-size:48px}.rule{margin-top:52px}.meta{display:grid;gap:12px}} </style></head><body><main><div class="wrap"><div class="hero"><div class="eyebrow">Idealy / Build complete</div><h1>Turn one clear idea into a beautiful product.</h1><p>A focused workspace for shaping the experience, validating the details, and moving from concept to launch.</p></div><div class="rule"></div><div class="meta"><span><strong>Product direction</strong> defined</span><span><strong>Interface system</strong> ready</span><span><strong>Launch checklist</strong> 4 items left</span></div></div></main></body></html>`;
      const demoStream = createUIMessageStream({
        execute: async ({ writer }) => {
          const textId = generateId();
          const documentId = generateId();
          const writeIfActive = (
            part: Parameters<typeof writer.write>[0]
          ): boolean => {
            if (request.signal.aborted) {
              return false;
            }
            try {
              writer.write(part);
              return true;
            } catch {
              return false;
            }
          };
          if (
            !(
              writeIfActive({ data: "code", type: "data-kind" }) &&
              writeIfActive({ data: documentId, type: "data-id" }) &&
              writeIfActive({
                data: "Mission workspace",
                type: "data-title",
              }) &&
              writeIfActive({
                data: demoTitle,
                type: "data-chat-title",
              }) &&
              writeIfActive({
                data: injectFreeIdealyBadge(demoPreview, true),
                type: "data-preview",
              }) &&
              writeIfActive({ data: true, type: "data-clear" }) &&
              writeIfActive({ id: textId, type: "text-start" })
            )
          ) {
            return;
          }
          for (const chunk of demoText.match(/.{1,18}(?:\s|$)/g) ?? [
            demoText,
          ]) {
            if (!(await waitForDemoChunk(request.signal, demoChunkDelayMs))) {
              return;
            }
            if (
              !writeIfActive({ delta: chunk, id: textId, type: "text-delta" })
            ) {
              return;
            }
          }
          if (!writeIfActive({ id: textId, type: "text-end" })) {
            return;
          }
          for (let end = 160; end <= demoCode.length; end += 160) {
            if (!(await waitForDemoChunk(request.signal, demoChunkDelayMs))) {
              return;
            }
            if (
              !writeIfActive({
                data: demoCode.slice(0, end),
                type: "data-codeDelta",
              })
            ) {
              return;
            }
          }
          if (writeIfActive({ data: demoCode, type: "data-codeDelta" })) {
            writeIfActive({ data: true, type: "data-finish" });
          }
        },
      });
      return createUIMessageStreamResponse({ stream: demoStream });
    }

    const [botIdResult, session] = await Promise.all([
      checkBotId().catch(() => null),
      getSafeSession(request),
    ]);

    if (botIdResult?.isBot) {
      return new ChatbotError("forbidden:api").toResponse();
    }

    let effectiveUser = session?.user;
    if (!effectiveUser && isDevelopmentEnvironment) {
      effectiveUser = {
        email: "obrienmak18@gmail.com",
        id: "5ba1542b-5ed1-4d5c-b6de-4c133277d695",
        type: "regular",
      };
    }

    if (!effectiveUser) {
      return new ChatbotError("unauthorized:chat").toResponse();
    }

    if (requestBody.editTarget) {
      const editChat = await getChatById({ id });
      if (!editChat || editChat.userId !== effectiveUser.id) {
        return new ChatbotError("forbidden:chat").toResponse();
      }

      const target = requestBody.editTarget;
      const normalizedTargetId = target.id.replace(/^backend-/, "");
      let targetMessage: DBMessage | undefined;
      if (
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(
          normalizedTargetId
        )
      ) {
        const [candidate] = await getMessageById({ id: normalizedTargetId });
        if (candidate?.chatId === id && candidate.role === "user") {
          targetMessage = candidate;
        }
      }

      if (!targetMessage) {
        const priorMessages = await getMessagesByChatId({ id });
        const exactMatches = priorMessages.filter((candidate) => {
          if (candidate.role !== "user") {
            return false;
          }
          if (getStoredUserMessageText(candidate) === target.content.trim()) {
            return true;
          }
          return (
            !target.content.trim() &&
            Array.isArray(candidate.parts) &&
            candidate.parts.some(
              (part) =>
                Boolean(part) &&
                typeof part === "object" &&
                (part as { type?: unknown }).type === "file"
            )
          );
        });
        exactMatches.sort(
          (left, right) =>
            Math.abs(left.createdAt.getTime() - target.createdAt) -
            Math.abs(right.createdAt.getTime() - target.createdAt)
        );
        [targetMessage] = exactMatches;
      }

      if (!targetMessage) {
        return Response.json(
          {
            error:
              "The message could not be found in this conversation. Reload the chat and try again.",
          },
          { status: 409 }
        );
      }

      await deleteMessagesByChatIdAfterTimestamp({
        chatId: id,
        timestamp: targetMessage.createdAt,
      });
    }

    // Build a non-null session for tools that require Session (not Session | null).
    // In dev mode when session is null, we synthesize one from effectiveUser.
    const effectiveSession = session ?? {
      expires: new Date(Date.now() + 86_400_000).toISOString(),
      user: effectiveUser,
    };

    const userWay = getUserWayFromRequest(request, requestBody?.selectedWay);
    const userTone = getUserToneFromRequest(request, requestBody?.selectedTone);
    const userDisplayName = getUserDisplayNameFromRequest(
      request,
      requestBody?.selectedUserName
    );
    const userLanguage =
      getUserLanguageFromRequest(request, requestBody?.selectedLanguage) ??
      "en";

    const lastUserPrompt =
      message?.role === "user" ? getTextFromMessageParts(message).trim() : "";

    // --- Agent resolution: prefer structured agents array from body, fall back to @mention ---
    const structuredAgents: string[] = Array.isArray(requestBody?.agents)
      ? requestBody.agents
      : [];
    const headerAgents = (request.headers.get("x-idealy-agents") ?? "")
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean);
    const mentionedAgentCandidate =
      lastUserPrompt.match(/(?:^|\s)@([A-Za-z0-9_-]{2,40})/)?.[1] ?? null;
    const roster = getMissionAgentRoster(userWay);

    // Merge all agent sources, deduplicate, and validate against roster
    const allAgentCandidates = [
      ...new Set([
        ...structuredAgents,
        ...headerAgents,
        ...(mentionedAgentCandidate ? [mentionedAgentCandidate] : []),
      ]),
    ];
    const resolvedAgents = allAgentCandidates
      .map(
        (candidate) =>
          roster.find(
            (agent) => agent.name.toLowerCase() === candidate.toLowerCase()
          )?.name
      )
      .filter((name): name is string => !!name);
    const requestedAgents = resolvedAgents.slice(0, 3);
    const requestedAgent = requestedAgents[0] ?? null;
    const connectorCandidates = [
      ...(Array.isArray(requestBody.connectors) ? requestBody.connectors : []),
      ...(request.headers.get("x-idealy-connectors") ?? "").split(","),
    ];
    const selectedConnectors = Array.from(
      new Set(
        connectorCandidates
          .filter(
            (candidate): candidate is string => typeof candidate === "string"
          )
          .map((candidate) => candidate.trim().toLowerCase())
          .filter((candidate) =>
            [
              "exa",
              "fal",
              "pexels",
              "github",
              "google",
              "google-drive",
              "vercel",
              "canva",
              "figma",
              "notion",
              "slack",
            ].includes(candidate)
          )
      )
    );
    const selectedServerConnectors = selectedConnectors
      .filter((candidate) => ["exa", "fal", "pexels"].includes(candidate))
      .filter(
        (connectorId) =>
          getConnectorDefinition(connectorId)?.availability === "configured"
      );
    const selectedFallbackToolNames = getConnectorFallbackToolNames(
      selectedServerConnectors
    );
    const hasSelectedServerConnectors = selectedServerConnectors.length > 0;
    const selectedConnectorFallbackInstruction = hasSelectedServerConnectors
      ? `\n\n[SELECTED CONNECTOR FALLBACK]\nOnly these selected connectors have configured direct-server fallback tools: ${selectedFallbackToolNames.join(", ") || "none"}. Do not claim to use another connector or delegate connector work. If the selected connector is unavailable on this fallback path, say the Edge request failed and the connector cannot be used in this response.`
      : "";

    // Fast, resilient interceptor for conversational greetings across all environments
    if (lastUserPrompt && isSimpleGreeting(lastUserPrompt)) {
      const existingChat = await getChatById({ id }).catch(() => null);
      if (!existingChat && message?.role === "user") {
        await saveChat({
          id,
          title: getDefaultChatTitle(userLanguage),
          userId: effectiveUser.id,
          visibility: selectedVisibilityType,
        }).catch(() => undefined);
      }
      if (message?.role === "user") {
        await saveMessages({
          messages: [
            {
              attachments: [],
              chatId: id,
              createdAt: new Date(),
              id: message.id,
              parts: message.parts,
              role: "user",
            },
          ],
        }).catch(() => undefined);
      }

      const greetingReply = getGreetingReply({
        agentName: requestedAgent,
        displayName: userDisplayName,
        language: userLanguage,
        tone: userTone,
        way: userWay,
      });

      const greetingStream = createUIMessageStream({
        execute: async ({ writer }) => {
          const textId = generateId();
          writer.write({ id: textId, type: "text-start" });
          for (const chunk of greetingReply.match(/.{1,14}(?:\s|$)/g) ?? [
            greetingReply,
          ]) {
            writer.write({ delta: chunk, id: textId, type: "text-delta" });
          }
          writer.write({ id: textId, type: "text-end" });
          writer.write({ data: true, type: "data-finish" });
        },
        onEnd: async ({ messages: finishedMessages }) => {
          if (finishedMessages.length > 0) {
            await saveMessages({
              messages: finishedMessages.map((m) => ({
                attachments: [],
                chatId: id,
                createdAt: new Date(),
                id: m.id,
                parts: m.parts,
                role: m.role,
              })),
            }).catch(() => undefined);
          }
        },
      });

      return createUIMessageStreamResponse({ stream: greetingStream });
    }

    const requestedChatModel = requestBody.selectedChatModel;
    const chatModel =
      requestedChatModel !== "auto" &&
      chatModels.some((model) => model.id === requestedChatModel)
        ? requestedChatModel
        : DEFAULT_CHAT_MODEL;

    await checkIpRateLimit(ipAddress(request));

    const userType: UserType = effectiveUser.type;

    const messageCount = await getMessageCountByUserId({
      differenceInHours: 1,
      id: effectiveUser.id,
    });

    if (messageCount >= entitlementsByUserType[userType].maxMessagesPerHour) {
      return new ChatbotError("rate_limit:chat").toResponse();
    }

    const isToolApprovalFlow = Boolean(messages);

    const chat = await getChatById({ id });
    let messagesFromDb: DBMessage[] = [];
    let titlePromise: Promise<string> | null = null;

    if (chat) {
      if (chat.userId !== effectiveUser.id) {
        return new ChatbotError("forbidden:chat").toResponse();
      }
      messagesFromDb = await getMessagesByChatId({ id });
      if (
        message?.role === "user" &&
        (isPlaceholderChatTitle(chat.title) ||
          (requestBody.editTarget && messagesFromDb.length === 0))
      ) {
        titlePromise = generateTitleFromUserMessage({
          language: userLanguage,
          message,
        });
      }
    }

    let uiMessages: ChatMessage[];

    if (isToolApprovalFlow && messages) {
      const dbMessages = convertToUIMessages(messagesFromDb);
      const approvalStates = new Map(
        messages.flatMap(
          (m) =>
            m.parts
              ?.filter(
                (p: Record<string, unknown>) =>
                  p.state === "approval-responded" ||
                  p.state === "output-denied"
              )
              .map((p: Record<string, unknown>) => [
                String(p.toolCallId ?? ""),
                p,
              ]) ?? []
        )
      );
      uiMessages = dbMessages.map((msg) => ({
        ...msg,
        parts: msg.parts.map((part) => {
          if (
            "toolCallId" in part &&
            approvalStates.has(String(part.toolCallId))
          ) {
            return { ...part, ...approvalStates.get(String(part.toolCallId)) };
          }
          return part;
        }),
      })) as ChatMessage[];
    } else {
      uiMessages = [
        ...convertToUIMessages(messagesFromDb),
        message as ChatMessage,
      ];
    }

    if (!chat && message?.role === "user") {
      await saveChat({
        id,
        title: getFallbackChatTitle(lastUserPrompt, userLanguage),
        userId: effectiveUser.id,
        visibility: selectedVisibilityType,
      });
      titlePromise = generateTitleFromUserMessage({
        language: userLanguage,
        message,
      });
    }

    const { longitude, latitude, city, country } = geolocation(request);

    const requestHints: RequestHints = {
      city,
      country,
      latitude,
      longitude,
    };

    if (message?.role === "user") {
      await saveMessages({
        messages: [
          {
            attachments: [],
            chatId: id,
            createdAt: new Date(),
            id: message.id,
            parts: message.parts,
            role: "user",
          },
        ],
      });
    }

    const modelConfig = chatModels.find((m) => m.id === chatModel);
    const modelCapabilities = await getCapabilities();
    const capabilities = modelCapabilities[chatModel];
    const isReasoningModel = capabilities?.reasoning === true;
    const supportsTools = capabilities?.tools === true;

    const modelInputMessages = uiMessages.map((uiMessage) => {
      const parts = (
        uiMessage.parts as unknown as Record<string, unknown>[]
      ).flatMap((part) => {
        if (part.type !== "file") {
          return [part];
        }

        const mediaType =
          typeof part.mediaType === "string" ? part.mediaType : "";
        const supportsFileContents =
          capabilities?.vision === true &&
          (mediaType.startsWith("image/") || mediaType === "application/pdf");
        if (supportsFileContents) {
          return [part];
        }

        const filename =
          typeof part.filename === "string"
            ? part.filename
            : typeof part.name === "string"
              ? part.name
              : "Fichier sans nom";
        return [
          {
            text: `[Pièce jointe conservée dans la conversation : ${JSON.stringify(filename)} (${JSON.stringify(mediaType)}). Le modèle choisi ne peut pas lire le contenu de ce format dans cette conversation. L’original reste joint et téléchargeable.]`,
            type: "text",
          },
        ];
      });
      return { ...uiMessage, parts };
    }) as unknown as UIMessage[];
    const modelMessages = await convertToModelMessages(modelInputMessages);

    const stream = createUIMessageStream({
      execute: async ({ writer: dataStream }) => {
        const modelName = modelConfig?.name ?? chatModel;
        let hasModelActivity = false;
        let healthCheckTimer: ReturnType<typeof setTimeout> | undefined;

        const clearHealthCheckTimer = () => {
          if (healthCheckTimer) {
            clearTimeout(healthCheckTimer);
          }
        };

        const writeWaitingStatus = (
          phase: WaitingStatusData["phase"],
          messageText: string
        ) => {
          if (hasModelActivity && phase !== "thinking") {
            return;
          }
          dataStream.write({
            data: {
              message: messageText,
              modelId: chatModel,
              modelName,
              phase,
            },
            transient: true,
            type: "data-waiting-status",
          });
        };

        const statusLanguage = getUserLanguageFromRequest(request);
        writeWaitingStatus(
          "waiting",
          getChatWaitingMessage(statusLanguage, "connecting")
        );

        healthCheckTimer = setTimeout(() => {
          getModelAvailability(chatModel)
            .then((availability) => {
              if (availability === "impacted") {
                writeWaitingStatus(
                  "health",
                  getChatWaitingMessage(statusLanguage, "modelSlow", modelName)
                );
              } else {
                writeWaitingStatus(
                  "still-waiting",
                  getChatWaitingMessage(statusLanguage, "preparing")
                );
              }
            })
            .catch(() => {
              writeWaitingStatus(
                "still-waiting",
                getChatWaitingMessage(statusLanguage, "preparing")
              );
            });
        }, HEALTH_CHECK_DELAY_MS);

        const markModelActive = () => {
          if (hasModelActivity) {
            return;
          }
          hasModelActivity = true;
          clearHealthCheckTimer();
          writeWaitingStatus(
            "thinking",
            getChatWaitingMessage(statusLanguage, "thinking")
          );
        };

        const stopWaitingStatus = () => {
          hasModelActivity = true;
          clearHealthCheckTimer();
        };

        const lastUserText =
          message?.role === "user"
            ? getTextFromMessageParts(message).trim()
            : "";

        if (lastUserText && isSimpleGreeting(lastUserText)) {
          stopWaitingStatus();
          const assistantId = generateId();
          const greetingReply = getGreetingReply({
            agentName: requestedAgent,
            displayName: userDisplayName,
            language: userLanguage,
            tone: userTone,
            way: userWay,
          });
          dataStream.write({ id: assistantId, type: "text-start" });
          dataStream.write({
            delta: greetingReply,
            id: assistantId,
            type: "text-delta",
          });
          dataStream.write({ id: assistantId, type: "text-end" });
          return;
        }

        if (
          shouldUseIdealyEdgeProvider() ||
          hasSelectedServerConnectors ||
          selectedConnectors.length > 0
        ) {
          let intentCategory: "CONVERSATION" | "IDEATION" | "EXECUTION" =
            "CONVERSATION";
          const idealyPrompt =
            message?.role === "user" ? getIdealyPrompt(uiMessages) : "";
          const idempotencyKey =
            message?.role === "user"
              ? `chat:${id}:${message.id}`
              : `chat:${id}:continuation`;

          let missionId: string | undefined;
          let missionRoute: IdealyRoute | undefined;
          let missionPlan:
            | Awaited<ReturnType<typeof createIdealyMissionPlan>>
            | undefined;

          if (idealyPrompt) {
            writeWaitingStatus(
              "thinking",
              getChatWaitingMessage(statusLanguage, "analyzing")
            );
            try {
              intentCategory = await classifyIdealyIntent(
                request,
                idealyPrompt
              );
            } catch (intentErr) {
              console.warn(
                "Intent classification fallback to CONVERSATION:",
                intentErr
              );
              intentCategory = "CONVERSATION";
            }
            dataStream.write({
              data: intentCategory,
              type: "data-idealy-intent",
            });

            // Une discussion ou une idéation restent sans effet de bord : elles
            // peuvent produire une réponse et une proposition, mais seule une
            // intention d’exécution ouvre un projet, une mission et le VFS.
            if (intentCategory === "EXECUTION") {
              const quotaReservation = await reserveFreeGeneration({
                actionType: "mission_execution",
                idempotencyKey,
                userId: effectiveUser.id,
              });

              if (!quotaReservation.allowed) {
                const assistantId = generateId();
                dataStream.write({ id: assistantId, type: "text-start" });
                dataStream.write({
                  delta:
                    quotaReservation.message ?? FREE_QUOTA_EXCEEDED_MESSAGE,
                  id: assistantId,
                  type: "text-delta",
                });
                dataStream.write({ id: assistantId, type: "text-end" });
                stopWaitingStatus();
                return;
              }

              writeWaitingStatus(
                "thinking",
                getChatWaitingMessage(statusLanguage, "creating")
              );
              const activeWay = normalizeMissionWay(userWay);
              const mission = await createIdealyMission({
                chatId: id,
                intentCategory,
                prompt: idealyPrompt,
                request,
                way: activeWay,
              });
              missionId = mission.id;
              dataStream.write({
                data: mission.id,
                type: "data-idealy-mission",
              });

              writeWaitingStatus(
                "thinking",
                getChatWaitingMessage(statusLanguage, "planning")
              );
              missionRoute = routeIdealyRequest({
                intent: intentCategory,
                prompt: idealyPrompt,
              });
              dataStream.write({
                data: missionRoute,
                type: "data-idealy-route",
              });
              missionPlan = await createIdealyMissionPlan({
                idempotencyKey: `${idempotencyKey}:plan`,
                missionId,
                prompt: idealyPrompt,
                request,
                requestedAgent,
                requestedAgents,
                way: activeWay,
              });
              dataStream.write({ data: missionPlan, type: "data-idealy-plan" });
              await updateIdealyMission({
                dna: {
                  intentCategory,
                  plan: missionPlan,
                  route: missionRoute,
                  stage: "planned",
                  ...(requestedAgent ? { requestedAgent } : {}),
                  ...(requestedAgents.length ? { requestedAgents } : {}),
                },
                missionId,
                request,
                status: "planned",
              });
              await commitFreeGeneration({
                idempotencyKey,
                userId: effectiveUser.id,
              });
            }
          }

          try {
            if (intentCategory === "EXECUTION" && missionId && missionPlan) {
              const assistantId = generateId();
              dataStream.write({ id: assistantId, type: "text-start" });
              const agentPrefix = requestedAgent ? `@${requestedAgent}` : null;
              const isFocusedRoute = missionRoute?.depth === "focused";
              const planMessage = userLanguage?.startsWith("en")
                ? agentPrefix
                  ? agentPrefix +
                    " has prepared a proposed plan for **" +
                    missionPlan.projectKind +
                    (isFocusedRoute
                      ? "**. Only a focused build + verification run is scheduled (" +
                        String(missionRoute?.powerPoints ?? 10) +
                        " Power), and nothing has started yet. Review or edit the plan below, then approve it to launch."
                      : "**. The squad has not started yet. Review or edit the plan below, then approve it to start building.")
                  : "Here is the proposed plan for **" +
                    missionPlan.projectKind +
                    (isFocusedRoute
                      ? "**. A focused build + verification run is scheduled (" +
                        String(missionRoute?.powerPoints ?? 10) +
                        " Power), and nothing has started yet. Review or edit the plan below, then approve it to launch."
                      : "**. The squad has not started yet. Review or edit the plan below, then approve it to start building.")
                : userLanguage?.startsWith("es")
                  ? agentPrefix
                    ? agentPrefix +
                      " preparó una propuesta para **" +
                      missionPlan.projectKind +
                      (isFocusedRoute
                        ? "**. Se programó una ejecución enfocada de construcción y verificación (" +
                          String(missionRoute?.powerPoints ?? 10) +
                          " Power) y aún no ha empezado. Revisa o modifica el plan y apruébalo para iniciar."
                        : "**. El equipo aún no ha empezado. Revisa o modifica el plan y después apruébalo para comenzar.")
                    : "Este es el plan propuesto para **" +
                      missionPlan.projectKind +
                      (isFocusedRoute
                        ? "**. Se programó una ejecución enfocada de construcción y verificación (" +
                          String(missionRoute?.powerPoints ?? 10) +
                          " Power) y aún no ha empezado. Revisa o modifica el plan y apruébalo para iniciar."
                        : "**. El equipo aún no ha empezado. Revisa o modifica el plan y después apruébalo para comenzar.")
                  : agentPrefix
                    ? agentPrefix +
                      " a préparé une proposition pour **" +
                      missionPlan.projectKind +
                      (isFocusedRoute
                        ? "**. Une exécution ciblée construction + vérification (" +
                          String(missionRoute?.powerPoints ?? 10) +
                          " Power) est prévue et n’a pas encore démarré. Vérifiez ou modifiez le plan ci-dessous, puis validez-le pour lancer."
                        : "**. L’escouade n’a pas encore démarré. Vérifiez ou modifiez le plan ci-dessous, puis validez-le pour commencer.")
                    : "Plan enregistré pour **" +
                      missionPlan.projectKind +
                      (isFocusedRoute
                        ? "**. Une exécution ciblée construction + vérification (" +
                          String(missionRoute?.powerPoints ?? 10) +
                          " Power) est prévue et n’a pas encore démarré. Vérifiez ou modifiez le plan ci-dessous, puis validez-le pour lancer."
                        : "**. L’escouade n’a pas encore démarré. Vérifiez ou modifiez le plan ci-dessous, puis cliquez sur **Valider et lancer** pour commencer la construction.");
              dataStream.write({
                delta: planMessage,
                id: assistantId,
                type: "text-delta",
              });
              dataStream.write({ id: assistantId, type: "text-end" });
            } else {
              try {
                await streamIdealyEdgeResponse({
                  connectors: selectedConnectors,
                  dataStream,
                  designSpecification: missionPlan?.design,
                  idempotencyKey: `${idempotencyKey}:run`,
                  intentCategory,
                  language: userLanguage,
                  messages: uiMessages,
                  missionId,
                  model: modelConfig?.edgeModel,
                  provider: modelConfig?.edgeProvider ?? modelConfig?.provider,
                  request,
                  requestedAgent,
                  requestedAgents,
                  userDisplayName,
                  userTone,
                  userWay,
                });
              } catch (edgeError) {
                let directModel: ReturnType<typeof getLanguageModel> | null =
                  null;
                try {
                  directModel = getLanguageModel(chatModel);
                } catch {
                  // Direct provider not configured
                }

                if (directModel) {
                  console.warn(
                    "Edge provider failed, falling back to direct server AI model with failover:",
                    edgeError instanceof Error
                      ? edgeError.message
                      : String(edgeError)
                  );
                  dataStream.merge(
                    createFailoverUIStream<ChatMessage>({
                      primaryModelId: chatModel,
                      runAttempt: (activeModelId) => {
                        const activeConfig = chatModels.find(
                          (m) => m.id === activeModelId
                        );
                        return streamText({
                          abortSignal: request.signal,
                          activeTools:
                            isReasoningModel && !supportsTools
                              ? []
                              : hasSelectedServerConnectors
                                ? selectedFallbackToolNames
                                : [
                                    "getWeather",
                                    "createDocument",
                                    "editDocument",
                                    "updateDocument",
                                    "requestSuggestions",
                                    "searchImages",
                                    "generateImage",
                                    "dispatchSubAgents",
                                    "webSearch",
                                    "executeSandbox",
                                    "generateVideo",
                                    "renderWidget",
                                  ],
                          instructions: `${systemPrompt({
                            language: userLanguage,
                            requestHints,
                            supportsTools,
                            userDisplayName,
                            userTone,
                            userWay,
                          })}\n\n[DSH/IDEALY ENGINEERING STANDARDS]\nHandle errors explicitly with recovery states, maintain 390px+ responsive layouts without overflow, support accessible dark/light themes, keep strings localized, and build complete interactive files via createDocument without placeholders. Use believable product copy, avoid lorem ipsum and decorative emoji icons, split substantial interfaces into reusable modules, and review the design at 390px, 820px, and 1440px before finishing.${selectedConnectorFallbackInstruction}${hasSelectedServerConnectors ? "" : selectedAgentsInstruction(requestedAgents, userLanguage)}`,
                          messages: modelMessages,
                          model: getLanguageModel(activeModelId),
                          onAbort() {
                            stopWaitingStatus();
                          },
                          onChunk({ chunk }) {
                            if (isModelStreamActivity(chunk)) {
                              markModelActive();
                            }
                          },
                          onEnd() {
                            stopWaitingStatus();
                          },
                          onError() {
                            stopWaitingStatus();
                          },
                          providerOptions: {
                            ...(activeConfig?.reasoningEffort && {
                              openai: {
                                reasoningEffort: activeConfig.reasoningEffort,
                              },
                            }),
                          },
                          stopWhen: isStepCount(5),
                          telemetry: {
                            functionId: "stream-text",
                            isEnabled: isProductionEnvironment,
                          },
                          tools: {
                            createDocument: createDocument({
                              dataStream,
                              modelId: activeModelId,
                              session: effectiveSession,
                            }),
                            dispatchSubAgents: dispatchSubAgents({
                              dataStream,
                            }),
                            editDocument: editDocument({
                              dataStream,
                              session: effectiveSession,
                            }),
                            executeSandbox: executeSandbox(),
                            generateImage: generateImage(),
                            generateVideo: generateVideo(),
                            getWeather,
                            renderWidget: renderWidget(),
                            requestSuggestions: requestSuggestions({
                              dataStream,
                              modelId: activeModelId,
                              session: effectiveSession,
                            }),
                            searchImages: searchImages(),
                            updateDocument: updateDocument({
                              dataStream,
                              modelId: activeModelId,
                              session: effectiveSession,
                            }),
                            webSearch: webSearch(),
                          },
                        });
                      },
                      sendReasoning: isReasoningModel,
                    })
                  );
                } else {
                  throw edgeError;
                }
              }
            }
            stopWaitingStatus();
          } catch (error) {
            if (intentCategory === "EXECUTION") {
              await refundFreeGeneration({
                idempotencyKey,
                userId: effectiveUser.id,
              }).catch(() => undefined);
            }
            if (missionId) {
              await updateIdealyMission({
                missionId,
                request,
                status: "needs-fix",
                validation: {
                  error: error instanceof Error ? error.message : String(error),
                  status: "failed",
                },
              }).catch(() => undefined);
            }
            throw error;
          }
        } else {
          dataStream.merge(
            createFailoverUIStream<ChatMessage>({
              primaryModelId: chatModel,
              runAttempt: (activeModelId) => {
                const activeConfig = chatModels.find(
                  (m) => m.id === activeModelId
                );
                return streamText({
                  abortSignal: request.signal,
                  activeTools:
                    isReasoningModel && !supportsTools
                      ? []
                      : hasSelectedServerConnectors
                        ? selectedFallbackToolNames
                        : [
                            "getWeather",
                            "createDocument",
                            "editDocument",
                            "updateDocument",
                            "requestSuggestions",
                            "searchImages",
                            "generateImage",
                            "dispatchSubAgents",
                            "webSearch",
                            "executeSandbox",
                            "generateVideo",
                            "renderWidget",
                          ],
                  instructions: `${systemPrompt({
                    language: userLanguage,
                    requestHints,
                    supportsTools,
                    userDisplayName,
                    userTone,
                    userWay,
                  })}\n\n[DSH/IDEALY ENGINEERING STANDARDS]\nHandle errors explicitly with recovery states, maintain 390px+ responsive layouts without overflow, support accessible dark/light themes, keep strings localized, and build complete interactive files via createDocument without placeholders. Use believable product copy, avoid lorem ipsum and decorative emoji icons, split substantial interfaces into reusable modules, and review the design at 390px, 820px, and 1440px before finishing.${selectedConnectorFallbackInstruction}${hasSelectedServerConnectors ? "" : selectedAgentsInstruction(requestedAgents, userLanguage)}`,
                  messages: modelMessages,
                  model: getLanguageModel(activeModelId),
                  onAbort() {
                    stopWaitingStatus();
                  },
                  onChunk({ chunk }) {
                    if (isModelStreamActivity(chunk)) {
                      markModelActive();
                    }
                  },
                  onEnd() {
                    stopWaitingStatus();
                  },
                  onError() {
                    stopWaitingStatus();
                  },
                  providerOptions: {
                    ...(activeConfig?.reasoningEffort && {
                      openai: { reasoningEffort: activeConfig.reasoningEffort },
                    }),
                  },
                  stopWhen: isStepCount(5),
                  telemetry: {
                    functionId: "stream-text",
                    isEnabled: isProductionEnvironment,
                  },
                  tools: {
                    createDocument: createDocument({
                      dataStream,
                      modelId: activeModelId,
                      session: effectiveSession,
                    }),
                    dispatchSubAgents: dispatchSubAgents({ dataStream }),
                    editDocument: editDocument({
                      dataStream,
                      session: effectiveSession,
                    }),
                    executeSandbox: executeSandbox(),
                    generateImage: generateImage(),
                    generateVideo: generateVideo(),
                    getWeather,
                    renderWidget: renderWidget(),
                    requestSuggestions: requestSuggestions({
                      dataStream,
                      modelId: activeModelId,
                      session: effectiveSession,
                    }),
                    searchImages: searchImages(),
                    updateDocument: updateDocument({
                      dataStream,
                      modelId: activeModelId,
                      session: effectiveSession,
                    }),
                    webSearch: webSearch(),
                  },
                });
              },
              sendReasoning: isReasoningModel,
            })
          );
        }

        if (titlePromise) {
          try {
            const title = await titlePromise;
            dataStream.write({ data: title, type: "data-chat-title" });
            await updateChatTitleById({ chatId: id, title });
          } catch {
            /* non-fatal */
          }
        }
      },
      generateId: generateUUID,
      onEnd: async ({ messages: finishedMessages }) => {
        if (isToolApprovalFlow) {
          await Promise.all(
            finishedMessages.map(async (finishedMsg) => {
              const existingMsg = uiMessages.find(
                (m) => m.id === finishedMsg.id
              );
              if (existingMsg) {
                await updateMessage({
                  id: finishedMsg.id,
                  parts: finishedMsg.parts,
                });
                return;
              }

              await saveMessages({
                messages: [
                  {
                    attachments: [],
                    chatId: id,
                    createdAt: new Date(),
                    id: finishedMsg.id,
                    parts: finishedMsg.parts,
                    role: finishedMsg.role,
                  },
                ],
              });
            })
          );
        } else if (finishedMessages.length > 0) {
          await saveMessages({
            messages: finishedMessages.map((currentMessage) => ({
              attachments: [],
              chatId: id,
              createdAt: new Date(),
              id: currentMessage.id,
              parts: currentMessage.parts,
              role: currentMessage.role,
            })),
          });
        }
      },
      onError: (error) => {
        const detail = error instanceof Error ? error.message : String(error);
        return localizeChatStreamError(detail, userLanguage);
      },
      originalMessages: isToolApprovalFlow ? uiMessages : undefined,
    });

    return createUIMessageStreamResponse({
      async consumeSseStream({ stream: sseStream }) {
        if (!process.env.REDIS_URL) {
          return;
        }
        try {
          const streamContext = getStreamContext();
          if (streamContext) {
            const streamId = generateId();
            await createStreamId({ chatId: id, streamId });
            await streamContext.createNewResumableStream(
              streamId,
              () => sseStream
            );
          }
        } catch {
          /* non-critical */
        }
      },
      stream,
    });
  } catch (error) {
    const vercelId = request.headers.get("x-vercel-id");

    if (error instanceof ChatbotError) {
      return error.toResponse();
    }

    if (
      error instanceof Error &&
      error.message?.includes(
        "AI Gateway requires a valid credit card on file to service requests"
      )
    ) {
      console.warn(
        "The configured AI Gateway rejected the request; direct provider credentials are required. No Gateway credit card is needed.",
        { vercelId }
      );
      return new ChatbotError("offline:chat", error.message).toResponse();
    }

    console.error("Unhandled error in chat API:", error, { vercelId });
    return new ChatbotError("offline:chat").toResponse();
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return new ChatbotError("bad_request:api").toResponse();
  }

  const session = await getSafeSession(request);

  if (!session?.user) {
    return new ChatbotError("unauthorized:chat").toResponse();
  }

  const chat = await getChatById({ id });

  if (chat?.userId !== session.user.id) {
    return new ChatbotError("forbidden:chat").toResponse();
  }

  const deletedChat = await deleteChatById({ id });

  return Response.json(deletedChat, { status: 200 });
}

export async function PATCH(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return new ChatbotError("bad_request:api").toResponse();
  }

  const body = (await request.json().catch(() => ({}))) as { title?: string };
  const title = body?.title?.trim();

  if (!title) {
    return new ChatbotError("bad_request:api").toResponse();
  }

  const session = await getSafeSession(request);

  if (!session?.user) {
    return new ChatbotError("unauthorized:chat").toResponse();
  }

  const chat = await getChatById({ id });

  if (chat?.userId !== session.user.id) {
    return new ChatbotError("forbidden:chat").toResponse();
  }

  await updateChatTitleById({ chatId: id, title });

  return Response.json({ id, title }, { status: 200 });
}
