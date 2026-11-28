import type {
  Artifact,
  AssistantToolActivity,
  Attachment,
  IntentionMode,
  MissionFileActivity,
  MissionPlan,
  MissionRoute,
  SubAgentProgress,
} from "../types";
import { authenticatedFetch, getBearerToken } from "./firebase";

export interface AssistantStreamCallbacks {
  onArtifact?: (artifact: Omit<Artifact, "id" | "createdAt">) => void;
  onChunk: (chunk: string) => void;
  onComplete?: (reasoningDuration?: number) => void;
  onError?: (error: Error) => void;
  onMissionFileEvent?: (event: MissionFileActivity) => void;
  onMissionPlan?: (missionId: string, plan: MissionPlan) => void;
  onMissionRoute?: (route: MissionRoute) => void;
  onReasoningChunk?: (chunk: string) => void;
  onSubAgentProgress?: (progress: SubAgentProgress) => void;
  onToolActivity?: (activity: AssistantToolActivity) => void;
}

export interface SendMessageOptions {
  agents?: string[];
  attachments?: Attachment[];
  callbacks: AssistantStreamCallbacks;
  connectors?: string[];
  content: string;
  conversationId: string;
  conversationTitle?: string;
  deepThink?: boolean;
  editTarget?: {
    content: string;
    createdAt: number;
    id: string;
  };
  messageId?: string;
  mode: IntentionMode;
  signal?: AbortSignal;
  spaceInstructions?: string;
  way?: string;
  webSearch?: boolean;
}

const CHAT_ID_MAP_KEY = "idealy_backend_chat_ids_v1";
const AUTO_MODEL_ID = "auto";

type UiStreamEvent = {
  type?: string;
  id?: string;
  delta?: unknown;
  data?: unknown;
  errorText?: unknown;
};

export function parseMissionFileActivity(value: unknown): MissionFileActivity | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const event = value as Record<string, unknown>;
  if (
    typeof event.missionId !== "string" ||
    typeof event.eventType !== "string" ||
    typeof event.sequence !== "number" ||
    !Number.isFinite(event.sequence)
  ) return null;

  const file = event.file && typeof event.file === "object" && !Array.isArray(event.file)
    ? event.file as Record<string, unknown>
    : null;
  const payload = event.payload && typeof event.payload === "object" && !Array.isArray(event.payload)
    ? event.payload as Record<string, unknown>
    : undefined;

  return {
    eventType: event.eventType,
    missionId: event.missionId,
    sequence: event.sequence,
    ...(typeof event.path === "string" ? { path: event.path } : {}),
    ...(file
      ? {
          file: {
            ...(typeof file.path === "string" ? { path: file.path } : {}),
            ...(typeof file.status === "string" ? { status: file.status } : {}),
            ...(typeof file.content === "string" ? { content: file.content } : {}),
            ...(typeof file.language === "string" ? { language: file.language } : {}),
            ...(typeof file.version === "number" && Number.isFinite(file.version)
              ? { version: file.version }
              : {}),
            ...(typeof file.checksum === "string" || file.checksum === null
              ? { checksum: file.checksum }
              : {}),
          },
        }
      : {}),
    ...(payload ? { payload } : {}),
  };
}

function createUuid(): string {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getBackendChatId(conversationId: string): string {
  try {
    const saved = JSON.parse(
      localStorage.getItem(CHAT_ID_MAP_KEY) || "{}"
    ) as Record<string, string>;
    const existing = saved[conversationId];
    if (existing) {
      return existing;
    }
    const id = createUuid();
    localStorage.setItem(
      CHAT_ID_MAP_KEY,
      JSON.stringify({ ...saved, [conversationId]: id })
    );
    return id;
  } catch {
    return createUuid();
  }
}

export function linkBackendChatId(
  conversationId: string,
  backendChatId: string
): void {
  try {
    const saved = JSON.parse(
      localStorage.getItem(CHAT_ID_MAP_KEY) || "{}"
    ) as Record<string, string>;
    localStorage.setItem(
      CHAT_ID_MAP_KEY,
      JSON.stringify({ ...saved, [conversationId]: backendChatId })
    );
  } catch {
    // The remote history can still be read for this session if storage is disabled.
  }
}

export function getLinkedBackendChatIds(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CHAT_ID_MAP_KEY) || "{}") as Record<
      string,
      string
    >;
  } catch {
    return {};
  }
}

export function selectChatModel(
  payload: unknown,
  configuredModel?: string,
): string {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return configuredModel?.trim() || AUTO_MODEL_ID;
  }

  const catalog = payload as {
    defaultModel?: unknown;
    models?: unknown;
  };
  const modelIds = Array.isArray(catalog.models)
    ? catalog.models.flatMap((model) => {
        if (!model || typeof model !== "object" || Array.isArray(model)) {
          return [];
        }
        const id = (model as { id?: unknown }).id;
        return typeof id === "string" ? [id] : [];
      })
    : [];
  const preferred = configuredModel?.trim();
  if (preferred && modelIds.includes(preferred)) return preferred;
  if (
    typeof catalog.defaultModel === "string" &&
    modelIds.includes(catalog.defaultModel)
  ) {
    return catalog.defaultModel;
  }
  return modelIds.find((id) => id.toLowerCase().includes("deepseek"))
    ?? modelIds[0]
    ?? preferred
    ?? AUTO_MODEL_ID;
}

async function getSelectedModel(): Promise<string> {
  const configured = import.meta.env.VITE_IDEALY_CHAT_MODEL?.trim();

  try {
    const response = await authenticatedFetch("/api/models", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.ok) {
      return selectChatModel(await response.json(), configured);
    }
  } catch {
    // The chat endpoint will return the actionable connection error.
  }

  return configured || AUTO_MODEL_ID;
}

async function responseError(response: Response): Promise<Error> {
  const payload = (await response.json().catch(() => null)) as {
    error?: unknown;
    message?: unknown;
  } | null;
  const serverMessage =
    typeof payload?.error === "string"
      ? payload.error
      : typeof payload?.message === "string"
        ? payload.message
        : "";

  if (response.status === 401 || response.status === 403) {
    const fallback =
      typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("fr")
        ? "Le serveur n’a pas pu vérifier l’accès associé à votre session. Votre connexion locale n’est pas automatiquement déconnectée ; si l’erreur persiste, le pont d’identité Firebase–Supabase doit être vérifié côté serveur."
        : typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("es")
          ? "El servidor no pudo verificar el acceso asociado a tu sesión. Esto no significa que la sesión local se haya cerrado; si el error persiste, debe revisarse el puente de identidad Firebase–Supabase en el servidor."
          : "The server could not verify the access token associated with this session. This does not automatically mean your local sign-in has ended; if it persists, the Firebase–Supabase identity bridge needs a server-side check.";
    return new Error(serverMessage || fallback);
  }

  return new Error(
    serverMessage ||
      `The Idealy backend responded with status ${response.status}.`
  );
}

function artifactType(value: string): Artifact["type"] {
  if (value === "document" || value === "table" || value === "specification") {
    return value;
  }
  return "code";
}

export const AssistantRemoteService = {
  async streamResponse(options: SendMessageOptions): Promise<void> {
    const { content, conversationId, signal, callbacks } = options;
    if (signal?.aborted) {
      callbacks.onComplete?.();
      return;
    }

    const startedAt = Date.now();
    const remoteChatId = getBackendChatId(conversationId);
    const selectedChatModel = await getSelectedModel();

    const fileParts = await Promise.all(
      (options.attachments ?? []).map(async (attachment) => {
        let fileUrl = attachment.url;
        let mediaType = attachment.type || "application/octet-stream";

        if (attachment.file) {
          try {
            const formData = new FormData();
            formData.set("file", attachment.file, attachment.name);
            const upload = await authenticatedFetch("/api/files/upload", {
              body: formData,
              credentials: "same-origin",
              method: "POST",
              signal,
            });
            if (upload.ok) {
              const result = (await upload.json()) as {
                contentType?: string;
                url?: string;
              };
              if (result.url && result.url.startsWith("https://")) {
                fileUrl = result.url;
                if (result.contentType) {
                  mediaType = result.contentType;
                }
              }
            }
          } catch {
            // Upload endpoint unavailable, fallback to inline data URL
          }

          // If no remote URL obtained, encode as data URL for direct multimodal AI inference
          if (!fileUrl || !fileUrl.startsWith("http")) {
            fileUrl = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = () => resolve(attachment.url || "");
              reader.readAsDataURL(attachment.file!);
            });
          }
        }

        if (fileUrl) {
          return {
            filename: attachment.name,
            mediaType,
            type: "file" as const,
            url: fileUrl,
          };
        }

        return {
          filename: attachment.name,
          mediaType: attachment.type || "application/octet-stream",
          type: "file" as const,
          url: attachment.url || "",
        };
      })
    );
    const parts = [
      ...(content.trim()
        ? [{ text: content.trim(), type: "text" as const }]
        : options.attachments?.length
          ? [
              {
                text: "Please review the files attached to this message.",
                type: "text" as const,
              },
            ]
          : []),
      ...fileParts,
    ];

    const bearerToken = await getBearerToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (bearerToken) {
      headers["Authorization"] = `Bearer ${bearerToken}`;
    }
    const userWay =
      options.way || localStorage.getItem("idealy_user_way") || "ninja";
    const userTone = localStorage.getItem("idealy_user_tone") || "concise";
    const userLanguage = localStorage.getItem("idealy_language") || "en";
    headers["x-idealy-user-way"] = userWay;
    headers["x-idealy-user-tone"] = userTone;
    headers["x-idealy-language"] = userLanguage;
    if (options.agents && options.agents.length > 0) {
      headers["x-idealy-agents"] = options.agents.join(",");
    }
    if (options.connectors && options.connectors.length > 0) {
      headers["x-idealy-connectors"] = options.connectors.join(",");
    }

    let response: Response;
    try {
      response = await fetch("/api/chat", {
        body: JSON.stringify({
          agents: options.agents || [],
          connectors: options.connectors || [],
          id: remoteChatId,
          ...(options.editTarget ? { editTarget: options.editTarget } : {}),
          message: {
            id: options.messageId || createUuid(),
            parts,
            role: "user",
          },
          selectedChatModel,
          selectedLanguage: userLanguage,
          selectedTone: userTone,
          selectedVisibilityType: "private",
          selectedWay: userWay,
        }),
        credentials: "same-origin",
        headers,
        method: "POST",
        signal,
      });
    } catch (error) {
      if (signal?.aborted) {
        callbacks.onComplete?.();
        return;
      }
      const networkError =
        error instanceof Error
          ? error
          : new Error("Unable to connect to the Idealy backend.");
      callbacks.onError?.(networkError);
      throw networkError;
    }

    if (!response.ok) {
      const error = await responseError(response);
      callbacks.onError?.(error);
      throw error;
    }
    if (!response.body) {
      const error = new Error(
        "The Idealy backend responded without a generation stream."
      );
      callbacks.onError?.(error);
      throw error;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = "";
    let code = "";
    let kind = "code";
    let title = options.conversationTitle || "Production Idealy";
    let missionId = "";
    let receivedMissionFiles = false;
    let frameError: Error | null = null;

    const handleFrame = (frame: string) => {
      const dataLines = frame
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"));
      if (dataLines.length === 0) {
        return;
      }
      const raw = dataLines
        .map((line) => line.slice(5).trimStart())
        .join("\n")
        .trim();
      if (!raw || raw === "[DONE]") {
        return;
      }

      let event: UiStreamEvent;
      try {
        event = JSON.parse(raw) as UiStreamEvent;
      } catch {
        return;
      }

      if (event.type === "text-delta" && typeof event.delta === "string") {
        callbacks.onChunk(event.delta);
      } else if (event.type === "data-kind" && typeof event.data === "string") {
        kind = event.data;
      } else if (
        event.type === "data-title" &&
        typeof event.data === "string"
      ) {
        title = event.data;
      } else if (
        event.type === "data-codeDelta" &&
        typeof event.data === "string"
      ) {
        code = event.data;
      } else if (
        event.type === "data-idealy-mission" &&
        typeof event.data === "string"
      ) {
        missionId = event.data;
      } else if (
        event.type === "data-idealy-plan" &&
        missionId &&
        event.data &&
        typeof event.data === "object"
      ) {
        callbacks.onMissionPlan?.(missionId, event.data as MissionPlan);
      } else if (
        event.type === "data-idealy-route" &&
        event.data &&
        typeof event.data === "object"
      ) {
        callbacks.onMissionRoute?.(event.data as MissionRoute);
      } else if (
        event.type === "data-idealy-tool-activity" &&
        event.data &&
        typeof event.data === "object"
      ) {
        const activity = event.data as AssistantToolActivity;
        if (
          typeof activity.toolCallId === "string" &&
          [
            "webSearch",
            "searchImages",
            "generateImage",
            "dispatchSubAgents",
            "generateVideo",
            "renderWidget",
            "connectorAction",
          ].includes(activity.kind) &&
          ["input-available", "output-available", "output-error"].includes(
            activity.state
          )
        ) {
          callbacks.onToolActivity?.({
            input:
              activity.input && typeof activity.input === "object"
                ? activity.input
                : {},
            kind: activity.kind,
            ...(typeof activity.connectorId === "string" ? { connectorId: activity.connectorId } : {}),
            ...(typeof activity.toolId === "string" ? { toolId: activity.toolId } : {}),
            output:
              activity.output && typeof activity.output === "object"
                ? activity.output
                : undefined,
            state: activity.state,
            toolCallId: activity.toolCallId,
          });
        }
      } else if (
        event.type === "data-idealy-file-event" &&
        event.data &&
        typeof event.data === "object"
      ) {
        const fileEvent = parseMissionFileActivity(event.data);
        if (fileEvent) {
          if (
            (fileEvent.eventType === "file_saved" ||
              fileEvent.eventType === "file_content") &&
            typeof fileEvent.file?.content === "string"
          ) {
            receivedMissionFiles = true;
          }
          callbacks.onMissionFileEvent?.(fileEvent);
        }
      } else if (
        event.type === "data-idealy-subagent" &&
        event.data &&
        typeof event.data === "object"
      ) {
        const candidate = event.data as SubAgentProgress;
        const validStatuses = ["queued", "running", "completed", "failed"];
        if (
          typeof candidate.objective === "string" &&
          typeof candidate.squad === "string" &&
          typeof candidate.timestamp === "number" &&
          Array.isArray(candidate.agents)
        ) {
          const agents = candidate.agents.flatMap((agent) =>
            agent &&
            typeof agent.id === "string" &&
            typeof agent.name === "string" &&
            typeof agent.role === "string" &&
            typeof agent.task === "string" &&
            validStatuses.includes(agent.status)
              ? [
                  {
                    id: agent.id.slice(0, 100),
                    name: agent.name.slice(0, 48),
                    role: agent.role.slice(0, 80),
                    status: agent.status,
                    task: agent.task.slice(0, 1200),
                    ...(typeof agent.summary === "string"
                      ? { summary: agent.summary.slice(0, 900) }
                      : {}),
                  },
                ]
              : []
          );
          if (agents.length && agents.length <= 5) {
            callbacks.onSubAgentProgress?.({
              agents,
              objective: candidate.objective.slice(0, 1200),
              squad: candidate.squad.slice(0, 48),
              timestamp: candidate.timestamp,
            });
          }
        }
      } else if (event.type === "error") {
        frameError = new Error(
          typeof event.errorText === "string"
            ? event.errorText
            : "La génération a échoué côté backend."
        );
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        pending += decoder.decode(value, { stream: true });
        const frames = pending.split(/\r?\n\r?\n/);
        pending = frames.pop() ?? "";
        frames.forEach(handleFrame);
        if (frameError) {
          throw frameError;
        }
      }
      pending += decoder.decode();
      if (pending.trim()) {
        handleFrame(pending);
      }
      if (frameError) {
        throw frameError;
      }

      if (
        !signal?.aborted &&
        code.trim() &&
        (!receivedMissionFiles || artifactType(kind) !== "code")
      ) {
        callbacks.onArtifact?.({
          content: code,
          conversationId: "",
          language: "tsx",
          title,
          type: artifactType(kind),
        });
      }
      callbacks.onComplete?.(
        Math.max(1, Math.round((Date.now() - startedAt) / 1000))
      );
    } catch (error) {
      if (signal?.aborted) {
        callbacks.onComplete?.();
        return;
      }
      const streamError =
        error instanceof Error
          ? error
          : new Error("Le flux de génération a été interrompu.");
      callbacks.onError?.(streamError);
      throw streamError;
    } finally {
      if (signal?.aborted) {
        await reader.cancel().catch(() => undefined);
      }
    }
  },
};
