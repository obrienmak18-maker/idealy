import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  LayoutGrid,
  Mic,
  Paperclip,
  Plug,
  Plus,
  Radio,
  Square,
  User,
  X,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../../context/AppContext";
import {
  getAgentsForWay,
  STATIC_AGENT_REGISTRY,
} from "../../services/agentRegistry";
import {
  CHAT_EXECUTABLE_CONNECTOR_IDS,
  type PublicConnectorDefinition,
  toUiConnectorDefinition,
} from "../../services/connectors";
import { authenticatedFetch, getBearerToken } from "../../services/firebase";
import { useTranslation } from "../../services/i18n";
import type { Attachment } from "../../types";
import { getConnectorBrandLogo } from "../connectors/brand-logos";
import {
  type ConnectorDefinition,
  DEFAULT_CONNECTORS_CATALOG,
} from "../connectors/default-connectors";

type SpeechResultLike = {
  isFinal: boolean;
  0: { transcript: string };
};

type SpeechEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechResultLike>;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

const MAX_DICTATION_BYTES = 10 * 1024 * 1024;
const TRANSCRIPTION_TIMEOUT_MS = 30_000;

function extensionForAudioType(type: string) {
  const baseType = type.split(";")[0]?.trim().toLowerCase();
  if (baseType === "audio/mp4" || baseType === "audio/m4a") {
    return "m4a";
  }
  if (baseType === "audio/ogg") {
    return "ogg";
  }
  if (baseType === "audio/wav" || baseType === "audio/x-wav") {
    return "wav";
  }
  if (baseType === "audio/mpeg") {
    return "mp3";
  }
  return "webm";
}

type ComposerProps = { placement?: "conversation" | "home" };

export const Composer: React.FC<ComposerProps> = ({
  placement = "conversation",
}) => {
  const {
    draft,
    setDraft,
    sendMessage,
    stopGeneration,
    generationStatus,
    setActivePage,
    userWay,
    language,
    deepThink,
    webSearch,
  } = useApp();
  const { t } = useTranslation();
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [slashQuery, setSlashQuery] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [attachedConnectors, setAttachedConnectors] = useState<string[]>([]);
  type ComposerAgentTag = {
    avatar: string;
    id: string;
    name: string;
    role: string;
    tint: string;
  };
  const [activeAgentTags, setActiveAgentTags] = useState<ComposerAgentTag[]>(
    []
  );

  const ROTATING_PROMPTS = useMemo(() => {
    const isEn = language === "en";
    const isEs = language === "es";

    if (!userWay) {
      if (isEn) {
        return [
          "Message Idealy...",
          "Describe the product you want to create...",
          "Type @ to mention an agent or / for a connector...",
          "Turn a rough idea into a clear project brief...",
          "Upload a wireframe or screenshot to get started...",
          "Ask for a responsive interface review...",
        ];
      }
      if (isEs) {
        return [
          "Mensaje a Idealy...",
          "Describe el producto que quieres crear...",
          "Escribe @ para mencionar un agente o / para una integración...",
          "Convierte una idea en un brief de proyecto claro...",
          "Sube un diseño o captura para comenzar...",
          "Pide una revisión de interfaz adaptable...",
        ];
      }
      return [
        "Message à Idealy...",
        "Décrivez le produit que vous voulez créer...",
        "Tapez @ pour mentionner un agent ou / pour une intégration...",
        "Transformez une idée en brief de projet clair...",
        "Importez une maquette ou une capture pour démarrer...",
        "Demandez une revue d’interface responsive...",
      ];
    }

    if (userWay === "mage") {
      if (isEn) {
        return [
          "Message Idealy...",
          "Ask Natsu to forge blazing React components...",
          "Type @ to summon a mage or / for an arcane connector...",
          "Ask Erza to orchestrate the magic architecture...",
          "Upload an image or screenshot to transmute into code...",
          "Cast security and performance audits with Mirajane...",
        ];
      }
      if (isEs) {
        return [
          "Mensaje a Idealy...",
          "Pide a Natsu crear componentes React ardientes...",
          "Escribe @ para invocar un mago o / para un conector...",
          "Pide a Erza diseñar la arquitectura mágica...",
          "Arrastra un diseño para transmutarlo en código...",
          "Optimiza el rendimiento y la seguridad con Mirajane...",
        ];
      }
      return [
        "Message à Idealy...",
        "Demandez à Natsu d'enflammer vos composants React...",
        "Tapez @ pour invoquer un mage ou / pour un connecteur...",
        "Demandez à Erza d'orchestrer l'architecture magique...",
        "Importez une maquette à transmuter en code...",
        "Purifiez la sécurité et la vitesse avec Mirajane...",
      ];
    }

    if (userWay === "hunter") {
      if (isEn) {
        return [
          "Message Idealy...",
          "Ask Gon to craft direct and punchy UI modules...",
          "Type @ to target a hunter or / for a specialized tool...",
          "Ask Netero to establish the core project structure...",
          "Upload a mockup to analyze and construct with Nen...",
          "Lock down precision and vulnerability tests with Kurapika...",
        ];
      }
      if (isEs) {
        return [
          "Mensaje a Idealy...",
          "Pide a Gon construir módulos UI directos y eficaces...",
          "Escribe @ para apuntar a un hunter o / para una herramienta...",
          "Pide a Netero estructurar la arquitectura del proyecto...",
          "Arrastra un diseño para analizarlo con Nen...",
          "Asegura la precisión y el rendimiento con Kurapika...",
        ];
      }
      return [
        "Message à Idealy...",
        "Demandez à Gon de forger des modules UI percutants...",
        "Tapez @ pour désigner un hunter ou / pour un outil...",
        "Demandez à Netero d'établir la structure fondamentale...",
        "Importez une maquette à analyser avec le Nen...",
        "Verrouillez la sécurité et la précision avec Kurapika...",
      ];
    }

    if (userWay === "professional") {
      if (isEn) {
        return [
          "Message Idealy...",
          "Ask Kevin to build production-grade full-stack features...",
          "Type @ to assign an engineer or / for an integration...",
          "Ask Alvin to understand your goal and route work to the right specialist...",
          "Upload wireframes or specs to convert into clean code...",
          "Run rigorous security, testing and QA with Maya...",
        ];
      }
      if (isEs) {
        return [
          "Mensaje a Idealy...",
          "Pide a Kevin desarrollar funciones de nivel de producción...",
          "Escribe @ para asignar un ingeniero o / para una integración...",
          "Pide a Alvin comprender tu objetivo y asignar el trabajo al especialista adecuado...",
          "Arrastra especificaciones o diseños para generar código limpio...",
          "Ejecuta auditorías de seguridad y pruebas con Maya...",
        ];
      }
      return [
        "Message à Idealy...",
        "Demandez à Kevin de développer des fonctionnalités de production...",
        "Tapez @ pour assigner un ingénieur ou / pour une intégration...",
        "Demandez à Alvin de comprendre votre objectif et de confier le travail au bon spécialiste...",
        "Importez des spécifications ou maquettes pour coder...",
        "Exécutez des audits de sécurité et tests rigoureux avec Maya...",
      ];
    }

    if (userWay === "ninja") {
      if (isEn) {
        return [
          "Message Idealy...",
          "Ask Naruto to build a responsive React UI...",
          "Type @ to mention an agent or / for a connector...",
          "Ask Minato to design the system architecture...",
          "Upload an image or screenshot to convert into code...",
          "Optimize performance and security with Shikamaru...",
        ];
      }
      if (isEs) {
        return [
          "Mensaje a Idealy...",
          "Pide a Naruto crear una interfaz en React...",
          "Escribe @ para mencionar un agente o / para un conector...",
          "Pide a Minato diseñar la arquitectura...",
          "Arrastra una imagen o diseño para convertirlo en código...",
          "Optimiza el rendimiento con Shikamaru...",
        ];
      }
      return [
        "Message à Idealy...",
        "Demandez à Naruto de coder un composant React...",
        "Tapez @ pour mentionner un agent ou / pour un connecteur...",
        "Demandez à Minato de concevoir l'architecture...",
        "Importez une maquette ou capture pour la coder...",
        "Optimisez la sécurité et la vitesse avec Shikamaru...",
      ];
    }

    if (isEn) {
      return [
        "Describe the project you want to create...",
        "Explain who will use it and what they need to do...",
        "Share a feature or workflow to start with...",
        "Ask Idealy to plan the first version...",
      ];
    }
    if (isEs) {
      return [
        "Describe el proyecto que quieres crear...",
        "Cuéntanos quién lo usará y qué necesita hacer...",
        "Comparte una función o flujo para empezar...",
        "Pide a Idealy que planifique la primera versión...",
      ];
    }
    return [
      "Décrivez le projet que vous voulez créer...",
      "Précisez qui l’utilisera et ce que cette personne doit faire...",
      "Partagez une fonction ou un parcours pour commencer...",
      "Demandez à Idealy de préparer une première version...",
    ];
  }, [language, userWay]);

  const [promptIndex, setPromptIndex] = useState(0);

  useEffect(() => {
    if (draft.trim().length > 0) {
      return;
    }
    const interval = setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % ROTATING_PROMPTS.length);
    }, 3600);
    return () => clearInterval(interval);
  }, [draft, ROTATING_PROMPTS.length]);

  const availableAgents = useMemo(() => {
    const list = [STATIC_AGENT_REGISTRY.alvin, ...getAgentsForWay(userWay)];
    if (!mentionQuery) {
      return list;
    }
    return list.filter(
      (a) =>
        a.name.toLowerCase().startsWith(mentionQuery) ||
        a.role.toLowerCase().includes(mentionQuery)
    );
  }, [userWay, mentionQuery]);

  const [verifiedConnectorIds, setVerifiedConnectorIds] = useState<Set<string>>(
    new Set()
  );
  const [connectorStatusState, setConnectorStatusState] = useState<
    "loading" | "ready" | "unavailable"
  >("loading");
  const [connectorConnectError, setConnectorConnectError] = useState<
    string | null
  >(null);
  const [connectorCatalog, setConnectorCatalog] = useState(
    DEFAULT_CONNECTORS_CATALOG
  );

  useEffect(() => {
    let active = true;
    authenticatedFetch("/api/idealy/connectors", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response: Response) => {
        if (!response.ok) {
          return;
        }
        const payload = await response.json().catch(() => null);
        if (active && Array.isArray(payload?.connectors)) {
          const apiCatalog = (
            payload.connectors as PublicConnectorDefinition[]
          ).map((item) =>
            toUiConnectorDefinition(item, (category) => category)
          );
          setConnectorCatalog(apiCatalog);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    authenticatedFetch("/api/idealy/connectors/status", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (res: Response) => {
        if (!res.ok) {
          if (active) {
            setConnectorStatusState("unavailable");
          }
          return;
        }
        const data = await res.json().catch(() => null);
        if (data?.integrations && Array.isArray(data.integrations) && active) {
          const connected = new Set<string>();
          for (const item of data.integrations) {
            const connectionType = item.connectionType ?? item.connection_type;
            const isUsable =
              connectionType === "oauth"
                ? ["active", "connected"].includes(item.status)
                : ["available", "active", "connected"].includes(item.status);
            if (item.serverReady && isUsable) {
              connected.add(item.provider);
              if (item.provider === "google-drive") {
                connected.add("google");
              }
            }
          }
          setVerifiedConnectorIds(connected);
          setConnectorStatusState("ready");
        } else if (active) {
          setConnectorStatusState("unavailable");
        }
      })
      .catch(() => {
        if (active) {
          setConnectorStatusState("unavailable");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const getConnectorStatusLabel = (
    connector: ConnectorDefinition,
    isAttached: boolean,
    isVerified: boolean
  ) => {
    if (isAttached) {
      return t("composer.attached");
    }
    if (isVerified) {
      return t("composer.connected");
    }
    if (connectorStatusState === "loading") {
      return t("composer.connectorStatusChecking");
    }
    if (connectorStatusState === "unavailable") {
      return t("composer.connectorStatusUnknown");
    }
    if (connector.auth === "oauth2") {
      return t("composer.toConnect");
    }
    return connector.configurationRequired
      ? t("connectors.configurationRequired")
      : t("connectors.configured");
  };

  const availableConnectors = useMemo(() => {
    // Keep the executable catalog visible even when account status cannot be
    // verified. The server remains authoritative when a selected connector is
    // used; a transient auth/status failure must not erase the user's options.
    const catalog = connectorCatalog.filter(
      (connector) =>
        CHAT_EXECUTABLE_CONNECTOR_IDS.has(connector.id) &&
        connector.availability !== "planned" &&
        connector.availability !== "deprecated"
    );
    if (!slashQuery) {
      return catalog;
    }
    return catalog.filter(
      (c) =>
        c.name.toLowerCase().includes(slashQuery) ||
        c.id.toLowerCase().includes(slashQuery) ||
        c.categoryLabel.toLowerCase().includes(slashQuery)
    );
  }, [connectorCatalog, slashQuery]);

  const startConnectorAuthorization = async (
    connector: ConnectorDefinition
  ) => {
    setConnectorConnectError(null);
    if (connector.id === "shopify") {
      // Shopify OAuth is store-specific. Continue in the connector page where
      // the merchant can enter and validate their shop domain.
      window.location.assign("/studio/connectors");
      return;
    }

    try {
      const bearer = await getBearerToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (bearer) headers.Authorization = `Bearer ${bearer}`;

      const endpoint =
        connector.id === "github"
          ? "/api/idealy/connectors/github/start"
          : connector.id === "vercel"
            ? "/api/idealy/connectors/vercel/start"
            : "/api/idealy/connectors/start";
      const body =
        connector.id === "github" || connector.id === "vercel"
          ? { returnOrigin: window.location.origin }
          : { provider: connector.id, returnOrigin: window.location.origin };
      const response = await authenticatedFetch(endpoint, {
        body: JSON.stringify(body),
        headers,
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        url?: string;
        authorizationUrl?: string;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.error || t("connectors.startFailed"));
      }
      const authorizationUrl = payload?.authorizationUrl || payload?.url;
      if (!authorizationUrl) throw new Error(t("connectors.startFailed"));
      window.location.assign(authorizationUrl);
    } catch (error) {
      setConnectorConnectError(
        error instanceof Error ? error.message : t("connectors.startFailed")
      );
    }
  };

  const insertAgentMention = (agentName: string) => {
    const agent = availableAgents.find(
      (a) => a.name.toLowerCase() === agentName.toLowerCase()
    );
    if (agent) {
      setActiveAgentTags((prev) => {
        if (prev.some((a) => a.id === agent.id)) {
          return prev;
        }
        if (prev.length >= 3) {
          return prev;
        }
        return [
          ...prev,
          {
            avatar: agent.avatar,
            id: agent.id,
            name: agent.name,
            role: agent.role,
            tint: agent.tint || "#f97316",
          },
        ];
      });
    }
    const textarea = textareaRef.current;
    const cursorPos = textarea?.selectionStart ?? draft.length;
    const textBefore = draft.slice(0, cursorPos);
    const textAfter = draft.slice(cursorPos);
    const replacedBefore = textBefore.replace(
      /(?:^|\s)@([a-zA-ZÀ-ÿ0-9_-]*)$/,
      (m) => {
        const leadingSpace = m.startsWith(" ") ? " " : "";
        return leadingSpace;
      }
    );
    setDraft(`${replacedBefore}${textAfter}`);
    setMentionQuery(null);
    setTimeout(() => {
      if (textareaRef.current) {
        const nextPos = replacedBefore.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextPos, nextPos);
      }
    }, 10);
  };

  const toggleConnector = (connectorId: string) => {
    setAttachedConnectors((prev) =>
      prev.includes(connectorId)
        ? prev.filter((id) => id !== connectorId)
        : [...prev, connectorId]
    );
    // Also remove the slash query from draft if present
    setDraft(draft.replace(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/, "").trim());
    setSlashQuery(null);
  };
  const [modelMode, setModelMode] = useState<
    "auto" | "discuter" | "construire"
  >(() => {
    try {
      const v = window.localStorage.getItem("idealy.model.mode");
      return v === "discuter" || v === "construire" ? v : "auto";
    } catch {
      return "auto";
    }
  });
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const chooseModel = (mode: "auto" | "discuter" | "construire") => {
    setModelMode(mode);
    setModelMenuOpen(false);
    try {
      window.localStorage.setItem("idealy.model.mode", mode);
    } catch {
      /* storage unavailable */
    }
  };

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [dictationActive, setDictationActive] = useState(false);
  const [dictationCancelable, setDictationCancelable] = useState(false);
  const [dictationLevel, setDictationLevel] = useState(0);
  const [dictationStatus, setDictationStatus] = useState("");
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [connectorsSubmenuOpen, setConnectorsSubmenuOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const transcriptionAbortRef = useRef<AbortController | null>(null);
  const dictationDraftRef = useRef(draft);
  const dictationTextRef = useRef("");
  const dictationCancelledRef = useRef(false);
  const recognitionFailedRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const speechWindow = window as SpeechRecognitionWindow;
  const SpeechRecognition =
    speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

  const isGenerating =
    generationStatus === "receiving" || generationStatus === "sending";
  const isEmpty = draft.trim().length === 0 && attachments.length === 0;

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 40), 360)}px`;
  }, [draft]);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData("text");
    if (text && text.length > 5000) {
      e.preventDefault();
      const docName = `prompt_doc_${Date.now()}.md`;
      const blob = new Blob([text], { type: "text/markdown" });
      const newAttachment: Attachment = {
        id: `att-${Date.now()}`,
        name: docName,
        size: text.length,
        type: "text/markdown",
        url: URL.createObjectURL(blob),
      };
      setAttachments((prev) => [...prev, newAttachment]);
      if (!draft.trim()) {
        setDraft(t("composer.reviewAttachmentPrompt"));
      }
    }
  };

  useEffect(() => {
    if (!addMenuOpen) {
      return;
    }
    const closeOutside = (event: PointerEvent) => {
      if (!addMenuRef.current?.contains(event.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      setAddMenuOpen(false);
      addButtonRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [addMenuOpen]);

  const releaseAudioCapture = () => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    analyserRef.current = null;
    audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });
    mediaStreamRef.current = null;
    setDictationLevel(0);
  };

  const insertDictationText = (transcript: string) => {
    const text = transcript.trim();
    if (!text) {
      return;
    }
    const current = dictationDraftRef.current;
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? start;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const leftSpace = before && !/\s$/.test(before) ? " " : "";
    const rightSpace = after && !/^\s|^[,.;:!?)]/.test(after) ? " " : "";
    const next = `${before}${leftSpace}${text}${rightSpace}${after}`;
    const cursor =
      before.length + leftSpace.length + text.length + rightSpace.length;
    dictationDraftRef.current = next;
    setDraft(next);
    window.requestAnimationFrame(() => {
      const input = textareaRef.current;
      if (!input) {
        return;
      }
      input.setSelectionRange(cursor, cursor);
    });
  };

  useEffect(
    () => () => {
      dictationCancelledRef.current = true;
      recognitionRef.current?.abort?.();
      recognitionRef.current = null;
      transcriptionAbortRef.current?.abort();
      transcriptionAbortRef.current = null;
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder?.state === "recording") {
        recorder.onstop = null;
        recorder.stop();
      }
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      audioContextRef.current?.close().catch(() => undefined);
      mediaStreamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
    },
    []
  );

  const handleSend = () => {
    if (isEmpty || isGenerating || dictationCancelable) {
      return;
    }
    let promptToSend = draft.trim();

    // Strip parasitic @agent mentions from text and ensure agents are routed
    const agentsList = [...new Set(activeAgentTags.map((a) => a.id))];
    for (const agent of availableAgents) {
      const regex = new RegExp(`(^|\\s)@${agent.name}\\b`, "gi");
      if (regex.test(promptToSend)) {
        if (!agentsList.includes(agent.id)) {
          agentsList.push(agent.id);
        }
        promptToSend = promptToSend.replace(regex, "$1");
      }
    }
    for (const tag of activeAgentTags) {
      const activeTagRegex = new RegExp(`(^|\\s)@${tag.name}\\b`, "gi");
      promptToSend = promptToSend.replace(activeTagRegex, "$1");
    }
    promptToSend = promptToSend.replace(/[ \t]{2,}/g, " ").trim();

    sendMessage(promptToSend, attachments, {
      agents: agentsList,
      connectors: attachedConnectors,
      deepThink,
      webSearch,
    });
    setAttachments([]);
    setActiveAgentTags([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const startAudioMeter = (stream: MediaStream) => {
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) {
      return;
    }

    let context: AudioContext | null = null;
    let analyser: AnalyserNode;
    try {
      context = new AudioContextConstructor();
      analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;
      context.createMediaStreamSource(stream).connect(analyser);
      audioContextRef.current = context;
      analyserRef.current = analyser;
    } catch {
      context?.close().catch(() => undefined);
      return;
    }

    const samples = new Uint8Array(analyser.fftSize);
    let lastUpdate = 0;
    const sample = (time: number) => {
      const currentAnalyser = analyserRef.current;
      if (!currentAnalyser) {
        return;
      }
      currentAnalyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const value of samples) {
        const normalized = (value - 128) / 128;
        sum += normalized * normalized;
      }
      const rms = Math.sqrt(sum / samples.length);
      const level = Math.min(1, Math.max(0, (rms - 0.012) * 5.2));
      if (time - lastUpdate > 70) {
        setDictationLevel(level);
        lastUpdate = time;
      }
      animationFrameRef.current = requestAnimationFrame(sample);
    };
    animationFrameRef.current = requestAnimationFrame(sample);
  };

  const transcriptionAvailability = async (): Promise<{
    available: boolean;
    status: number;
  }> => {
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return { available: false, status: 0 };
    }
    try {
      const response = await authenticatedFetch("/api/idealy/transcribe", {
        cache: "no-store",
        method: "GET",
      });
      return { available: response.ok, status: response.status };
    } catch {
      return { available: false, status: 0 };
    }
  };

  const startWhisperDictation = async () => {
    dictationTextRef.current = "";
    setDictationStatus(t("voice.requestingMic"));
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (dictationCancelledRef.current) {
        return;
      }
      const name = error instanceof DOMException ? error.name : "";
      const message =
        name === "NotFoundError"
          ? t("voice.noMic")
          : name === "NotAllowedError" || name === "SecurityError"
            ? t("voice.micDenied")
            : t("voice.permissionsUnavailable");
      setDictationStatus(message);
      setDictationCancelable(false);
      return;
    }
    if (dictationCancelledRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      setDictationCancelable(false);
      return;
    }
    mediaStreamRef.current = stream;
    startAudioMeter(stream);
    const chunks: Blob[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      releaseAudioCapture();
      setDictationStatus(t("voice.transcriptionFailed"));
      setDictationCancelable(false);
      return;
    }
    let recordedBytes = 0;
    recorderRef.current = recorder;
    recorder.onerror = () => {
      dictationCancelledRef.current = true;
      setDictationStatus(t("voice.transcriptionFailed"));
      setDictationCancelable(false);
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
    };
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recordedBytes += event.data.size;
        if (recordedBytes > MAX_DICTATION_BYTES) {
          dictationCancelledRef.current = true;
          setDictationStatus(t("voice.recordingTooLarge"));
          setDictationCancelable(false);
          if (recorder.state !== "inactive") {
            recorder.stop();
          }
          return;
        }
        chunks.push(event.data);
      }
    };
    recorder.onstop = async () => {
      recorderRef.current = null;
      releaseAudioCapture();
      setDictationActive(false);
      if (dictationCancelledRef.current) {
        dictationCancelledRef.current = false;
        dictationTextRef.current = "";
        setDictationCancelable(false);
        return;
      }
      const blob = new Blob(chunks, {
        type: recorder.mimeType || "audio/webm",
      });
      if (blob.size < 800) {
        setDictationStatus(t("voice.noVoice"));
        setDictationCancelable(false);
        return;
      }
      setDictationStatus(t("voice.transcribing"));
      const controller = new AbortController();
      transcriptionAbortRef.current = controller;
      const timeoutId = window.setTimeout(
        () =>
          controller.abort(
            new DOMException("Transcription timed out", "TimeoutError")
          ),
        TRANSCRIPTION_TIMEOUT_MS
      );
      try {
        const body = new FormData();
        body.append(
          "audio",
          blob,
          `dictation.${extensionForAudioType(blob.type)}`
        );
        const res = await authenticatedFetch("/api/idealy/transcribe", {
          body,
          cache: "no-store",
          method: "POST",
          signal: controller.signal,
        });
        if (controller.signal.aborted) {
          return;
        }
        if (!res.ok) {
          const message =
            res.status === 401
              ? t("voice.signInRequired")
              : res.status === 413
                ? t("voice.recordingTooLarge")
                : res.status === 429
                  ? t("voice.rateLimited")
                  : res.status === 504
                    ? t("voice.transcriptionTimedOut")
                    : t("voice.transcriptionFailed");
          setDictationStatus(message);
          return;
        }
        const { text } = (await res.json()) as { text?: string };
        if (text) {
          insertDictationText(text);
          setDictationStatus("");
        } else {
          setDictationStatus(t("voice.noVoice"));
        }
      } catch {
        if (
          controller.signal.reason instanceof DOMException &&
          controller.signal.reason.name === "TimeoutError"
        ) {
          setDictationStatus(t("voice.transcriptionTimedOut"));
        } else if (!controller.signal.aborted) {
          setDictationStatus(t("voice.transcriptionFailed"));
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (transcriptionAbortRef.current === controller) {
          transcriptionAbortRef.current = null;
        }
        setDictationCancelable(false);
      }
    };
    try {
      recorder.start(1000);
    } catch {
      recorderRef.current = null;
      releaseAudioCapture();
      setDictationStatus(t("voice.startFailed"));
      setDictationCancelable(false);
      return;
    }
    setDictationActive(true);
    setDictationStatus(t("voice.statusListening"));
  };

  const toggleDictation = async () => {
    if (dictationCancelable && !dictationActive) {
      return;
    }
    if (dictationActive && recorderRef.current) {
      setDictationStatus(t("voice.transcribing"));
      recorderRef.current.stop();
      return;
    }
    if (dictationActive) {
      setDictationStatus(t("voice.stopping"));
      recognitionRef.current?.stop();
      releaseAudioCapture();
      setDictationActive(false);
      setDictationCancelable(false);
      return;
    }

    dictationCancelledRef.current = false;
    recognitionFailedRef.current = false;
    dictationDraftRef.current = draft;
    setDictationCancelable(true);
    setDictationStatus(t("voice.requestingMic"));
    const availability = await transcriptionAvailability();
    if (dictationCancelledRef.current) {
      return;
    }
    if (availability.available) {
      await startWhisperDictation();
      return;
    }
    if (!SpeechRecognition) {
      setDictationStatus(
        availability.status === 401
          ? t("voice.signInRequired")
          : availability.status === 503
            ? t("voice.serverUnavailable")
            : t("voice.unsupported")
      );
      setDictationCancelable(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setDictationStatus(t("voice.permissionsUnavailable"));
      setDictationCancelable(false);
      return;
    }

    dictationTextRef.current = "";
    setDictationStatus(t("voice.requestingMic"));

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (dictationCancelledRef.current) {
        return;
      }
      const name = error instanceof DOMException ? error.name : "";
      const message =
        name === "NotFoundError"
          ? t("voice.noMic")
          : name === "NotAllowedError" || name === "SecurityError"
            ? t("voice.micDenied")
            : t("voice.permissionsUnavailable");
      setDictationStatus(message);
      setDictationActive(false);
      setDictationCancelable(false);
      return;
    }

    if (dictationCancelledRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      setDictationCancelable(false);
      return;
    }
    if (!SpeechRecognition) {
      stream.getTracks().forEach((track) => {
        track.stop();
      });
      setDictationStatus(t("voice.unsupported"));
      setDictationCancelable(false);
      return;
    }

    mediaStreamRef.current = stream;
    startAudioMeter(stream);

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;
    setDictationStatus(t("voice.statusListening"));

    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (
        let index = event.resultIndex;
        index < event.results.length;
        index += 1
      ) {
        const result = event.results[index];
        if (result.isFinal) {
          finalText += result[0].transcript;
        } else {
          interimText += result[0].transcript;
        }
      }

      if (finalText.trim()) {
        dictationTextRef.current =
          `${dictationTextRef.current} ${finalText.trim()}`.trim();
      }
      setDictationStatus(
        interimText.trim()
          ? `${t("voice.statusListening")} ${interimText.trim()}`
          : t("voice.statusListening")
      );
    };

    recognition.onerror = (event) => {
      if (dictationCancelledRef.current) {
        setDictationActive(false);
        recognitionRef.current = null;
        releaseAudioCapture();
        return;
      }
      const messages: Record<string, string> = {
        "audio-capture": t("voice.noMic"),
        network: t("voice.transcriptionFailed"),
        "no-speech": t("voice.noVoice"),
        "not-allowed": t("voice.micDenied"),
        "service-not-allowed": t("voice.unsupported"),
      };
      recognitionFailedRef.current = true;
      setDictationStatus(
        messages[event.error] ?? t("voice.transcriptionFailed")
      );
      setDictationActive(false);
      recognitionRef.current = null;
      releaseAudioCapture();
      setDictationCancelable(false);
    };

    recognition.onend = () => {
      setDictationActive(false);
      recognitionRef.current = null;
      releaseAudioCapture();
      const wasCancelled = dictationCancelledRef.current;
      const hadError = recognitionFailedRef.current;
      const hasTranscript = Boolean(dictationTextRef.current.trim());
      if (!wasCancelled && !hadError && hasTranscript) {
        insertDictationText(dictationTextRef.current);
      }
      setDictationCancelable(false);
      dictationCancelledRef.current = false;
      recognitionFailedRef.current = false;
      dictationTextRef.current = "";
      if (!wasCancelled && !hadError) {
        setDictationStatus(
          hasTranscript ? t("voice.dictationDone") : t("voice.noVoice")
        );
      }
    };

    try {
      await audioContextRef.current?.resume();
      recognition.start();
      setDictationActive(true);
    } catch {
      setDictationStatus(t("voice.transcriptionFailed"));
      setDictationActive(false);
      recognitionRef.current = null;
      releaseAudioCapture();
      setDictationCancelable(false);
    }
  };

  const cancelDictation = () => {
    dictationCancelledRef.current = true;
    dictationTextRef.current = "";
    transcriptionAbortRef.current?.abort();
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
    recognitionRef.current?.abort?.();
    if (!recorderRef.current && !recognitionRef.current) {
      releaseAudioCapture();
    }
    setDictationActive(false);
    setDictationCancelable(false);
    setDictationStatus(t("voice.dictationCancelled"));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (mentionQuery !== null && availableAgents.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setMentionIndex((prev) => (prev + 1) % availableAgents.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setMentionIndex(
          (prev) => (prev - 1 + availableAgents.length) % availableAgents.length
        );
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const selected = availableAgents[mentionIndex] || availableAgents[0];
        if (selected) {
          insertAgentMention(selected.name);
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMentionQuery(null);
        return;
      }
    }
    if (slashQuery !== null && availableConnectors.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashIndex((prev) => (prev + 1) % availableConnectors.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex(
          (prev) =>
            (prev - 1 + availableConnectors.length) % availableConnectors.length
        );
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const selected =
          availableConnectors[slashIndex] || availableConnectors[0];
        if (selected) {
          toggleConnector(selected.id);
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setSlashQuery(null);
        return;
      }
    }
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }
    if (window.matchMedia?.("(max-width: 639px)").matches) {
      return;
    }
    event.preventDefault();
    handleSend();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files?.length) {
      return;
    }
    const additions: Attachment[] = Array.from(files).map((file) => ({
      file,
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: file.size,
      type: file.type,
      url:
        file.type.startsWith("image/") || file.type.startsWith("video/")
          ? URL.createObjectURL(file)
          : undefined,
    }));
    setAttachments((current) => [...current, ...additions]);
    event.target.value = "";
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) =>
      current.filter((attachment) => attachment.id !== id)
    );
  };

  return (
    <div
      className={`composer-dock relative z-10 w-full shrink-0 ${placement === "home" ? "mt-6 px-0 pb-0 pt-0" : "px-3 pb-3 pt-1 sm:px-4"}`}
    >
      <div
        className="composer-card relative mx-auto flex w-full max-w-3xl flex-col rounded-[26px] transition-[border-color,box-shadow,background-color] duration-200"
        data-composer-card
      >
        {/* Attachments, Active Connectors & Active Agent Badges (ChatGPT / Gemini style) */}
        {(attachments.length > 0 ||
          attachedConnectors.length > 0 ||
          activeAgentTags.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
            {/* Active Targeted Agent Badges (Multi-agent squad selection) */}
            {activeAgentTags.map((agentTag) => (
              <div
                className="flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold shadow-xs animate-scale-in"
                key={agentTag.id}
                style={{
                  backgroundColor: `${agentTag.tint}18`,
                  border: `1px solid ${agentTag.tint}40`,
                  color: agentTag.tint,
                }}
              >
                <img
                  alt={agentTag.name}
                  className="h-4 w-4 rounded-full object-cover ring-1 ring-white/20"
                  src={agentTag.avatar}
                />
                <span className="font-bold">@{agentTag.name}</span>
                <button
                  aria-label={t("composer.removeAgent")}
                  className="ml-1 rounded-full p-0.5 hover:bg-black/20 text-current transition-colors"
                  onClick={() =>
                    setActiveAgentTags((prev) =>
                      prev.filter((a) => a.id !== agentTag.id)
                    )
                  }
                  type="button"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}

            {/* Attached Connectors Badges (colored brand icon + color name) */}
            {attachedConnectors.map((cId) => {
              const connector = connectorCatalog.find((c) => c.id === cId) || {
                id: cId,
                name: cId,
              };
              return (
                <div
                  className="flex items-center gap-1.5 rounded-xl bg-bg-surface border border-border-subtle px-2.5 py-1 text-xs font-semibold shadow-xs animate-scale-in text-text-main"
                  key={cId}
                >
                  <div className="grid h-4 w-4 place-items-center">
                    {getConnectorBrandLogo(cId, "h-3.5 w-3.5", 14)}
                  </div>
                  <span>{connector.name}</span>
                  <button
                    aria-label={`Remove connector ${connector.name}`}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-bg-subtle text-text-muted hover:text-text-main transition-colors"
                    onClick={() =>
                      setAttachedConnectors((prev) =>
                        prev.filter((id) => id !== cId)
                      )
                    }
                    type="button"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

            {/* Rich Square Attachments Previews */}
            {attachments.map((attachment) => {
              const isImage =
                attachment.type?.startsWith("image/") ||
                /\.(png|jpe?g|webp|gif|svg)$/i.test(attachment.name);
              const isVideo =
                attachment.type?.startsWith("video/") ||
                /\.(mp4|webm|mov)$/i.test(attachment.name);
              return (
                <div
                  className="group relative flex flex-col justify-end h-16 w-16 rounded-xl border border-border-subtle bg-bg-surface overflow-hidden shadow-xs hover:border-brand-primary/50 transition-all shrink-0"
                  key={attachment.id}
                >
                  {isImage && attachment.url ? (
                    <img
                      alt={attachment.name}
                      className="absolute inset-0 h-full w-full object-cover transition-transform group-hover:scale-105"
                      src={attachment.url}
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-1 bg-bg-subtle/70">
                      {isVideo ? (
                        <Radio className="h-5 w-5 text-indigo-400 mb-0.5" />
                      ) : (
                        <Paperclip className="h-5 w-5 text-amber-400 mb-0.5" />
                      )}
                      <span className="text-[9px] font-mono text-text-muted uppercase truncate max-w-full px-1">
                        {attachment.name.split(".").pop()}
                      </span>
                    </div>
                  )}
                  <div className="relative z-10 bg-black/60 backdrop-blur-xs px-1 py-0.5 text-[8.5px] text-white truncate text-center">
                    {attachment.name}
                  </div>
                  <button
                    aria-label={`Retirer ${attachment.name}`}
                    className="absolute top-1 right-1 z-20 grid h-4.5 w-4.5 place-items-center rounded-full bg-black/70 text-white/80 hover:text-rose-400 hover:bg-black transition-colors"
                    onClick={() => removeAttachment(attachment.id)}
                    type="button"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div
          className={`relative ${placement === "home" ? "px-5 pt-2 pb-0" : "px-5 pt-4 pb-1"}`}
        >
          {/* @ Agent Mention Autocomplete */}
          {mentionQuery !== null && availableAgents.length > 0 && (
            <div
              aria-label={t("composer.selectAgent")}
              className="absolute bottom-full left-5 mb-2 z-50 w-72 max-h-60 overflow-y-auto rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.36)] backdrop-blur-md animate-scale-in"
              role="listbox"
            >
              <div className="px-2 py-1 text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                <span>{t("composer.mention")}</span>
                <span className="ml-2 font-normal normal-case tracking-normal">
                  {activeAgentTags.length}/3 · {t("composer.maxAgents")}
                </span>
              </div>
              {availableAgents.map((agent, i) => {
                const isSelected = activeAgentTags.some(
                  (a) => a.id === agent.id
                );
                return (
                  <button
                    aria-selected={i === mentionIndex || isSelected}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      i === mentionIndex
                        ? "bg-[var(--dsw-alias-interactive-bg-hover)] text-text-main"
                        : "hover:bg-[var(--dsw-alias-interactive-bg-hover)] text-text-muted hover:text-text-main"
                    }`}
                    disabled={!isSelected && activeAgentTags.length >= 3}
                    key={agent.id}
                    onClick={() => insertAgentMention(agent.name)}
                    role="option"
                    type="button"
                  >
                    <img
                      alt={agent.name}
                      className="h-6 w-6 rounded-full object-cover ring-1 ring-white/10"
                      src={agent.avatar}
                      style={{ borderColor: agent.tint }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-semibold text-text-main"
                          style={{ color: agent.tint }}
                        >
                          @{agent.name}
                        </span>
                        <span className="text-[10px] text-text-muted truncate">
                          ({agent.role})
                        </span>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* / Slash Command Connectors Autocomplete */}
          {slashQuery !== null && availableConnectors.length > 0 && (
            <div
              aria-label={t("composer.connectorMenuTitle")}
              className="absolute bottom-full left-5 mb-2 z-50 w-[min(20rem,calc(100vw-2.5rem))] max-h-64 overflow-y-auto rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.36)] backdrop-blur-md animate-scale-in"
              role="listbox"
            >
              <div className="px-2 py-1 text-[10px] font-semibold text-text-muted uppercase tracking-wider flex items-center justify-between">
                <span>{t("composer.connectorMenuTitle")}</span>
                <span className="text-[9px] lowercase font-normal opacity-70">
                  {t("composer.connectorMenuHint")}
                </span>
              </div>
              {availableConnectors.map((connector, i) => {
                const isAttached = attachedConnectors.includes(connector.id);
                const isVerified = verifiedConnectorIds.has(connector.id);
                return (
                  <button
                    aria-selected={i === slashIndex}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      i === slashIndex
                        ? "bg-[var(--dsw-alias-interactive-bg-hover)] text-text-main"
                        : "hover:bg-[var(--dsw-alias-interactive-bg-hover)] text-text-muted hover:text-text-main"
                    }`}
                    key={connector.id}
                    onClick={() => toggleConnector(connector.id)}
                    role="option"
                    type="button"
                  >
                    <div className="grid h-6 w-6 place-items-center rounded-lg bg-bg-surface border border-border-subtle p-1 shrink-0">
                      {getConnectorBrandLogo(connector.id, "h-4 w-4", 16)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-text-main">
                          /{connector.id}
                        </span>
                        <span className="text-[10px] text-text-muted">
                          · {connector.name}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-text-muted truncate mt-0.5">
                        {t(
                          `connectors.description.${connector.id}`,
                          connector.description
                        )}
                      </p>
                    </div>
                    {isAttached ? (
                      <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                        {t("composer.attached")}
                      </span>
                    ) : (
                      <span className="text-[10px] text-zinc-500 bg-white/5 px-1.5 py-0.5 rounded">
                        {getConnectorStatusLabel(
                          connector,
                          isAttached,
                          isVerified
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <textarea
            aria-label={t("composer.inputLabel")}
            className={`idealy-composer-input w-full ${placement === "home" ? "min-h-[36px]" : "min-h-[44px]"} max-h-[360px] resize-none overflow-y-auto bg-transparent p-0 text-[15px] leading-6 text-[var(--dsw-alias-label-primary)] placeholder:text-[var(--dsw-alias-label-caption)] focus:outline-none focus:ring-0`}
            data-composer-input
            enterKeyHint="enter"
            onChange={(event) => {
              const val = event.target.value;
              if (val.length > 5000) {
                const docName = `prompt_doc_${Date.now()}.md`;
                const blob = new Blob([val], { type: "text/markdown" });
                const newAttachment: Attachment = {
                  id: `att-${Date.now()}`,
                  name: docName,
                  size: val.length,
                  type: "text/markdown",
                  url: URL.createObjectURL(blob),
                };
                setAttachments((prev) => [...prev, newAttachment]);
                setDraft(t("composer.reviewAttachmentPrompt"));
                return;
              }
              dictationDraftRef.current = val;
              setDraft(val);
              if (!dictationActive) {
                setDictationStatus("");
              }
              const cursorPos = event.target.selectionStart ?? val.length;
              const textBefore = val.slice(0, cursorPos);
              const mentionMatch = textBefore.match(
                /(?:^|\s)@([a-zA-ZÀ-ÿ0-9_-]*)$/
              );
              if (mentionMatch) {
                setMentionQuery(mentionMatch[1].toLowerCase());
                setMentionIndex(0);
                setSlashQuery(null);
              } else {
                setMentionQuery(null);
                const slashMatch = textBefore.match(
                  /(?:^|\s)\/([a-zA-Z0-9_-]*)$/
                );
                if (slashMatch) {
                  setSlashQuery(slashMatch[1].toLowerCase());
                  setSlashIndex(0);
                } else {
                  setSlashQuery(null);
                }
              }
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={ROTATING_PROMPTS[promptIndex]}
            ref={textareaRef}
            rows={1}
            style={{ caretColor: "var(--idealy-indigo)" }}
            value={draft}
          />
        </div>

        {dictationStatus && (
          <div
            aria-busy={dictationCancelable}
            aria-live="polite"
            className="mx-3 mb-1.5 flex min-h-9 items-center justify-between gap-3 rounded-xl border border-[var(--idealy-teal-petrol)]/25 bg-[var(--idealy-teal-petrol)]/8 px-3 py-1.5 text-xs text-[var(--dsw-alias-label-primary)]"
            role="status"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {dictationActive && (
                <div
                  aria-hidden="true"
                  className="flex h-4 items-center gap-0.5"
                >
                  {[0.45, 0.85, 1, 0.72, 0.5].map((scale, idx) => (
                    <span
                      className="w-0.5 rounded-full bg-[var(--idealy-teal-petrol)] transition-[height] duration-75"
                      key={idx}
                      style={{
                        height: `${Math.max(4, Math.round(4 + dictationLevel * 12 * scale))}px`,
                      }}
                    />
                  ))}
                </div>
              )}
              <span className="min-w-0 truncate font-medium">
                {dictationStatus}
              </span>
            </div>
            {dictationCancelable && (
              <button
                aria-label={t("voice.cancel")}
                className="shrink-0 rounded-lg border border-border-subtle/70 bg-surface-card/70 px-2.5 py-1 text-[11px] font-medium text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--idealy-teal-petrol)]"
                onClick={cancelDictation}
                type="button"
              >
                {t("voice.cancel")}
              </button>
            )}
          </div>
        )}

        <div
          className={`flex ${placement === "home" ? "min-h-[44px]" : "min-h-[52px]"} items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1`}
        >
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <input
              aria-label={
                language === "fr"
                  ? "Choisir des fichiers"
                  : language === "es"
                    ? "Elegir archivos"
                    : "Choose files"
              }
              className="hidden"
              multiple
              onChange={handleFileChange}
              ref={fileInputRef}
              type="file"
            />
            <input
              accept="image/*"
              aria-label={
                language === "fr"
                  ? "Choisir des photos"
                  : language === "es"
                    ? "Elegir fotos"
                    : "Choose photos"
              }
              className="hidden"
              multiple
              onChange={handleFileChange}
              ref={photoInputRef}
              type="file"
            />
            <div className="relative" ref={addMenuRef}>
              <button
                aria-expanded={addMenuOpen}
                aria-haspopup="dialog"
                aria-label={
                  language === "fr"
                    ? "Ajouter au message"
                    : language === "es"
                      ? "Añadir al mensaje"
                      : "Add to message"
                }
                className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-full text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-all duration-200 active:scale-95 focus-ring"
                onClick={() => {
                  setAddMenuOpen((open) => {
                    if (open) {
                      setConnectorsSubmenuOpen(false);
                    }
                    return !open;
                  });
                }}
                ref={addButtonRef}
                title={
                  language === "fr"
                    ? "Ajouter au message"
                    : language === "es"
                      ? "Añadir al mensaje"
                      : "Add to message"
                }
                type="button"
              >
                <Plus
                  aria-hidden="true"
                  className={
                    "h-[18px] w-[18px] transition-transform duration-200 " +
                    (addMenuOpen ? "rotate-45" : "")
                  }
                />
              </button>

              {addMenuOpen && (
                <section
                  aria-label={
                    language === "fr"
                      ? "Ajouter au message"
                      : language === "es"
                        ? "Añadir al mensaje"
                        : "Add to message"
                  }
                  className="composer-add-menu absolute bottom-[calc(100%+8px)] left-0 z-50 w-[min(280px,calc(100vw-24px))] rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-2 shadow-[0_12px_32px_rgba(0,0,0,0.32)] animate-scale-in"
                  role="dialog"
                >
                  {connectorsSubmenuOpen ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between pb-1.5 border-b border-[var(--dsw-alias-border-l1)] px-1">
                        <button
                          className="flex items-center gap-1 text-xs text-text-muted hover:text-text-main p-0.5 rounded transition-colors"
                          onClick={() => setConnectorsSubmenuOpen(false)}
                          type="button"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          <span>
                            {language === "fr"
                              ? "Retour"
                              : language === "es"
                                ? "Atrás"
                                : "Back"}
                          </span>
                        </button>
                        <span className="text-[11px] font-semibold text-text-main">
                          {t("composer.connectors")}
                        </span>
                      </div>

                      <div className="max-h-64 space-y-1 overflow-y-auto px-0.5">
                        {connectorConnectError ? (
                          <p
                            className="rounded-lg border border-rose-400/20 bg-rose-400/10 px-2 py-1.5 text-[11px] text-rose-200"
                            role="alert"
                          >
                            {connectorConnectError}
                          </p>
                        ) : null}
                        {connectorCatalog
                          .filter(
                            (connector) =>
                              CHAT_EXECUTABLE_CONNECTOR_IDS.has(connector.id) &&
                              connector.availability !== "planned" &&
                              connector.availability !== "deprecated"
                          )
                          .map((connector) => {
                            const isAttached = attachedConnectors.includes(
                              connector.id
                            );
                            const isVerified = verifiedConnectorIds.has(
                              connector.id
                            );
                            const needsOAuthConnect =
                              connector.auth === "oauth2" && !isVerified;
                            return (
                              <button
                                className={`flex w-full items-center justify-between py-1.5 px-2 rounded-lg text-xs transition-colors ${
                                  isAttached
                                    ? "bg-brand-primary/10 border border-brand-primary/30 text-text-main"
                                    : "bg-[var(--dsw-alias-bg-layer-1)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] text-text-main"
                                }`}
                                key={connector.id}
                                onClick={() => {
                                  if (needsOAuthConnect) {
                                    void startConnectorAuthorization(connector);
                                    return;
                                  }
                                  toggleConnector(connector.id);
                                }}
                                type="button"
                              >
                                <div className="flex items-center gap-2">
                                  <div className="relative grid h-4 w-4 place-items-center">
                                    {getConnectorBrandLogo(
                                      connector.id,
                                      "h-3.5 w-3.5",
                                      14
                                    )}
                                    {(isVerified ||
                                      connector.auth !== "oauth2") && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 ring-1 ring-[var(--dsw-alias-bg-layer-2)]"
                                      />
                                    )}
                                  </div>
                                  <span className="font-medium">
                                    {connector.name}
                                  </span>
                                </div>
                                <span
                                  className={`text-[10px] font-semibold flex items-center gap-1 ${
                                    isAttached
                                      ? "text-emerald-400"
                                      : needsOAuthConnect
                                        ? "text-amber-400"
                                        : isVerified
                                          ? "text-emerald-400/90"
                                          : "text-text-muted"
                                  }`}
                                >
                                  {getConnectorStatusLabel(
                                    connector,
                                    isAttached,
                                    isVerified
                                  )}
                                </span>
                              </button>
                            );
                          })}
                      </div>

                      <div className="pt-1.5 border-t border-[var(--dsw-alias-border-l1)]">
                        <button
                          className="flex w-full items-center justify-between px-2 py-1.5 rounded-lg text-xs font-semibold text-[var(--idealy-teal-petrol)] hover:bg-[var(--idealy-teal-bg)]/20 transition-colors"
                          onClick={() => {
                            setAddMenuOpen(false);
                            setConnectorsSubmenuOpen(false);
                            setActivePage("connectors");
                          }}
                          type="button"
                        >
                          <span>
                            {language === "fr"
                              ? "Gérer tous les connecteurs"
                              : language === "es"
                                ? "Gestionar todos los conectores"
                                : "Manage all connectors"}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="composer-add-heading">
                        {language === "fr"
                          ? "Ajouter"
                          : language === "es"
                            ? "Añadir"
                            : "Add"}
                      </p>
                      <button
                        className="composer-add-row"
                        onClick={() => {
                          setAddMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        type="button"
                      >
                        <Paperclip aria-hidden="true" />
                        <span>
                          {language === "fr"
                            ? "Fichier"
                            : language === "es"
                              ? "Archivo"
                              : "File"}
                        </span>
                      </button>
                      <button
                        className="composer-add-row"
                        onClick={() => {
                          setAddMenuOpen(false);
                          photoInputRef.current?.click();
                        }}
                        type="button"
                      >
                        <ImageIcon aria-hidden="true" />
                        <span>
                          {language === "fr"
                            ? "Photo"
                            : language === "es"
                              ? "Foto"
                              : "Photo"}
                        </span>
                      </button>
                      <button
                        className="composer-add-row"
                        onClick={() => {
                          setAddMenuOpen(false);
                          setDraft(
                            draft.endsWith(" ") || !draft
                              ? `${draft}@`
                              : `${draft} @`
                          );
                          setMentionQuery("");
                          textareaRef.current?.focus();
                        }}
                        type="button"
                      >
                        <User aria-hidden="true" className="text-amber-400" />
                        <span>{t("composer.mention")}</span>
                      </button>
                      <button
                        className="composer-add-row"
                        onClick={() => setConnectorsSubmenuOpen(true)}
                        type="button"
                      >
                        <Plug aria-hidden="true" className="text-violet-400" />
                        <span className="flex-1 text-left">
                          {t("composer.connectors")}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                      </button>
                      <button
                        className="composer-add-row"
                        onClick={() => {
                          setAddMenuOpen(false);
                          setActivePage("library");
                        }}
                        type="button"
                      >
                        <LayoutGrid aria-hidden="true" />
                        <span>Library</span>
                      </button>
                    </>
                  )}
                </section>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative">
              <button
                aria-expanded={modelMenuOpen}
                aria-haspopup="menu"
                aria-label="Choose action mode"
                className="flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] border border-border-subtle/60 focus-ring"
                onClick={() => setModelMenuOpen((o) => !o)}
                type="button"
              >
                {modelMode === "discuter"
                  ? "Chat"
                  : modelMode === "construire"
                    ? "Build"
                    : "Auto"}
                <ChevronDown aria-hidden="true" className="h-3 w-3" />
              </button>
              {modelMenuOpen && (
                <div
                  className="absolute bottom-[calc(100%+8px)] right-0 z-50 w-[min(240px,calc(100vw-24px))] rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.32)]"
                  role="menu"
                >
                  {(
                    [
                      ["auto", "Auto", "Smart detection (chat or build)"],
                      [
                        "discuter",
                        "Chat",
                        "Conversation & analysis without building",
                      ],
                      [
                        "construire",
                        "Build",
                        "Generate code and create the application",
                      ],
                    ] as const
                  ).map(([key, label, hint]) => (
                    <button
                      aria-checked={modelMode === key}
                      className="composer-add-row"
                      key={key}
                      onClick={() => chooseModel(key)}
                      role="menuitemradio"
                      type="button"
                    >
                      <span className="flex flex-1 flex-col text-left">
                        <span className="text-xs font-semibold">{label}</span>
                        <span className="text-[11px] text-[var(--dsw-alias-label-tertiary)]">
                          {hint}
                        </span>
                      </span>
                      {modelMode === key && (
                        <Check
                          aria-hidden="true"
                          className="h-4 w-4 text-[var(--idealy-teal-petrol)]"
                        />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {!isGenerating && (
              <>
                <button
                  aria-label={
                    language === "fr"
                      ? "Mode vocal temps réel (Idealy Live)"
                      : language === "es"
                        ? "Modo de voz en tiempo real (Idealy Live)"
                        : "Real-time voice mode (Idealy Live)"
                  }
                  className="grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-full text-[var(--dsw-alias-label-secondary)] hover:bg-emerald-500/10 hover:text-emerald-400 transition-all duration-200 active:scale-95 focus-ring"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent("idealy:open-live-voice")
                    )
                  }
                  title={
                    language === "fr"
                      ? "Mode vocal temps réel (Idealy Live)"
                      : language === "es"
                        ? "Modo de voz en tiempo real (Idealy Live)"
                        : "Real-time voice mode (Idealy Live)"
                  }
                  type="button"
                >
                  <Radio aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  aria-label={
                    dictationActive
                      ? t("voice.stop")
                      : dictationCancelable
                        ? dictationStatus
                        : t("voice.start")
                  }
                  aria-pressed={dictationActive}
                  className={
                    dictationActive
                      ? "dictation-button dictation-button-active grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-full bg-[var(--idealy-indigo)] text-white shadow-md transition-all duration-200 active:scale-95 focus-ring"
                      : "dictation-button grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-full text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-all duration-200 active:scale-95 focus-ring"
                  }
                  data-recording={dictationActive || undefined}
                  disabled={dictationCancelable && !dictationActive}
                  onClick={toggleDictation}
                  title={
                    dictationActive
                      ? t("voice.stop")
                      : dictationCancelable
                        ? dictationStatus
                        : t("voice.start")
                  }
                  type="button"
                >
                  {dictationActive ? (
                    <span aria-hidden="true" className="dictation-bars">
                      <i
                        style={{
                          height: `${Math.round(5 + dictationLevel * 13)}px`,
                        }}
                      />
                      <i
                        style={{
                          height: `${Math.round(7 + dictationLevel * 19)}px`,
                        }}
                      />
                      <i
                        style={{
                          height: `${Math.round(4 + dictationLevel * 11)}px`,
                        }}
                      />
                      <i
                        style={{
                          height: `${Math.round(6 + dictationLevel * 16)}px`,
                        }}
                      />
                      <i
                        style={{
                          height: `${Math.round(3 + dictationLevel * 9)}px`,
                        }}
                      />
                    </span>
                  ) : (
                    <Mic aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </>
            )}
            {isGenerating ? (
              <button
                aria-label={
                  language === "fr"
                    ? "Arrêter la réponse"
                    : language === "es"
                      ? "Detener respuesta"
                      : "Stop response"
                }
                className="grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-full bg-[var(--dsw-alias-state-error-primary)] text-white shadow-sm transition-all duration-200 active:scale-95 focus-ring"
                onClick={stopGeneration}
                title={
                  language === "fr"
                    ? "Arrêter la réponse"
                    : language === "es"
                      ? "Detener respuesta"
                      : "Stop response"
                }
                type="button"
              >
                <Square aria-hidden="true" className="h-4 w-4 fill-current" />
              </button>
            ) : isEmpty ? null : (
              <button
                aria-label={
                  language === "fr"
                    ? "Envoyer le message"
                    : language === "es"
                      ? "Enviar mensaje"
                      : "Send message"
                }
                className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full bg-gradient-to-tr from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] text-white hover:opacity-95 active:scale-95 transition-all duration-200 shadow-md hover:shadow-lg focus-ring animate-scale-in"
                disabled={dictationCancelable}
                onClick={handleSend}
                title={
                  language === "fr"
                    ? "Envoyer le message"
                    : language === "es"
                      ? "Enviar mensaje"
                      : "Send message"
                }
                type="button"
              >
                <ArrowUp aria-hidden="true" className="h-4 w-4 stroke-[2.2]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
