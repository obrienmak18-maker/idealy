export type GeminiLiveVoiceId =
  | "auto"
  | "Puck"
  | "Kore"
  | "Fenrir"
  | "Charon"
  | "Aoede"
  | "Leda"
  | "Orus"
  | "Zephyr";

export type LiveSpeakingStyle = "concise" | "coach" | "expressive";

export interface GeminiVoiceOption {
  description: Record<"en" | "fr" | "es", string>;
  id: Exclude<GeminiLiveVoiceId, "auto">;
  pairedWay: "ninja" | "mage" | "hunter" | "professional" | "all";
  pitchHz: number;
  speechPitch: number;
  speechRate: number;
  toneTag: Record<"en" | "fr" | "es", string>;
}

export const VOICE_PREF_STORAGE_KEY = "idealy_live_voice_v1";
export const VOICE_STYLE_STORAGE_KEY = "idealy_live_voice_style_v1";
export const VOICE_AUTO_INSERT_STORAGE_KEY = "idealy_live_auto_insert_v1";

export const GEMINI_LIVE_VOICES: readonly GeminiVoiceOption[] = [
  {
    description: {
      en: "Default signature of the Ninja Way — rapid brainstorming and sprint momentum.",
      es: "Firma de la Vía del Ninja — ritmo ágil y directo.",
      fr: "Signature par défaut de la Voie du Ninja — rythme rapide et échanges directs.",
    },
    id: "Puck",
    pairedWay: "ninja",
    pitchHz: 523.25,
    speechPitch: 1.06,
    speechRate: 1.08,
    toneTag: {
      en: "Energetic & Crisp",
      es: "Ágil y Vivo",
      fr: "Vif & Percutant",
    },
  },
  {
    description: {
      en: "Default signature of the Mage Way — expressive storytelling, UI craft, and nuance.",
      es: "Firma de la Vía del Mago — diseño expresivo y claridad creativa.",
      fr: "Signature de la Voie du Mage — narration fluide, design UI et nuance.",
    },
    id: "Kore",
    pairedWay: "mage",
    pitchHz: 440,
    speechPitch: 1.12,
    speechRate: 0.98,
    toneTag: {
      en: "Warm & Creative",
      es: "Cálida y Creativa",
      fr: "Chaleureuse & Créative",
    },
  },
  {
    description: {
      en: "Default signature of the Hunter Way — methodical debugging and architecture.",
      es: "Firma de la Vía del Cazador — arquitectura y depuración metódica.",
      fr: "Signature de la Voie du Hunter — analyse rigoureuse et débogage ciblé.",
    },
    id: "Fenrir",
    pairedWay: "hunter",
    pitchHz: 293.66,
    speechPitch: 0.88,
    speechRate: 0.96,
    toneTag: {
      en: "Deep & Tactical",
      es: "Firme y Táctica",
      fr: "Posée & Tactique",
    },
  },
  {
    description: {
      en: "Default signature of the Pro Way — calm executive clarity for roadmap reviews.",
      es: "Firma de la Vía Pro — claridad ejecutiva para revisar productos.",
      fr: "Signature de la Voie Pro — posture calme et précise pour piloter vos produits.",
    },
    id: "Charon",
    pairedWay: "professional",
    pitchHz: 329.63,
    speechPitch: 0.92,
    speechRate: 0.94,
    toneTag: {
      en: "Executive & Measured",
      es: "Ejecutiva y Serena",
      fr: "Structurée & Executive",
    },
  },
  {
    description: {
      en: "Balanced studio narrator ideal for design walkthroughs and user flows.",
      es: "Voz de estudio equilibrada para explicar pantallas y flujos.",
      fr: "Voix studio équilibrée, idéale pour explorer les écrans et parcours.",
    },
    id: "Aoede",
    pairedWay: "all",
    pitchHz: 493.88,
    speechPitch: 1.08,
    speechRate: 1.0,
    toneTag: {
      en: "Melodic & Clear",
      es: "Melódica y Clara",
      fr: "Mélodieuse & Claire",
    },
  },
  {
    description: {
      en: "Light conversational cadence built for fast daily iterations.",
      es: "Cadencia ligera pensada para iterar rápido cada día.",
      fr: "Cadence fluide et légère conçue pour les itérations quotidiennes.",
    },
    id: "Zephyr",
    pairedWay: "all",
    pitchHz: 587.33,
    speechPitch: 1.05,
    speechRate: 1.03,
    toneTag: {
      en: "Bright & Modern",
      es: "Luminosa y Moderna",
      fr: "Lumineuse & Moderne",
    },
  },
  {
    description: {
      en: "Refined documentary tone suited to specifications and product thinking.",
      es: "Tono editorial ideal para especificaciones y revisiones.",
      fr: "Timbre raffiné adapté aux spécifications produit et bilans qualité.",
    },
    id: "Leda",
    pairedWay: "all",
    pitchHz: 392.0,
    speechPitch: 1.0,
    speechRate: 0.95,
    toneTag: {
      en: "Calm & Editorial",
      es: "Serena y Editorial",
      fr: "Posée & Éditoriale",
    },
  },
  {
    description: {
      en: "Grounded studio baritone for technical trade-offs and security audits.",
      es: "Barítono técnico para decisiones de arquitectura y auditoría.",
      fr: "Baryton précis pour les arbitrages techniques et revues sécurité.",
    },
    id: "Orus",
    pairedWay: "all",
    pitchHz: 261.63,
    speechPitch: 0.86,
    speechRate: 0.97,
    toneTag: {
      en: "Authoritative & Crisp",
      es: "Directa y Precisa",
      fr: "Assurée & Précise",
    },
  },
];

export function getStoredVoicePreference(): GeminiLiveVoiceId {
  if (typeof window === "undefined") {
    return "auto";
  }
  const raw = window.localStorage.getItem(VOICE_PREF_STORAGE_KEY)?.trim();
  if (raw === "auto" || GEMINI_LIVE_VOICES.some((voice) => voice.id === raw)) {
    return raw as GeminiLiveVoiceId;
  }
  return "auto";
}

export function setStoredVoicePreference(voice: GeminiLiveVoiceId): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, voice);
  document.cookie = `idealy_live_voice=${encodeURIComponent(voice)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function getStoredVoiceStyle(): LiveSpeakingStyle {
  if (typeof window === "undefined") {
    return "concise";
  }
  const raw = window.localStorage.getItem(VOICE_STYLE_STORAGE_KEY);
  if (raw === "concise" || raw === "coach" || raw === "expressive") {
    return raw;
  }
  return "concise";
}

export function setStoredVoiceStyle(style: LiveSpeakingStyle): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(VOICE_STYLE_STORAGE_KEY, style);
}

export function getStoredAutoInsertTranscript(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  const raw = window.localStorage.getItem(VOICE_AUTO_INSERT_STORAGE_KEY);
  return raw === null ? true : raw === "true";
}

export function setStoredAutoInsertTranscript(enabled: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(VOICE_AUTO_INSERT_STORAGE_KEY, String(enabled));
}

export function resolveEffectiveVoice(
  way: string | null | undefined,
  preferred: GeminiLiveVoiceId
): Exclude<GeminiLiveVoiceId, "auto"> | null {
  if (preferred !== "auto") {
    return preferred;
  }
  if (!way) {
    return null;
  }
  const normalized = way.toLowerCase().trim();
  if (normalized === "mage") {
    return "Kore";
  }
  if (normalized === "hunter") {
    return "Fenrir";
  }
  if (normalized === "ninja") {
    return "Puck";
  }
  if (normalized === "professional") {
    return "Charon";
  }
  return null;
}

export const WAY_SIGNATURE_VOICES: readonly GeminiVoiceOption[] =
  GEMINI_LIVE_VOICES.filter((voice) => voice.pairedWay !== "all");

let activePreviewAudio: HTMLAudioElement | null = null;
let activePreviewObjectUrl: string | null = null;
let activePreviewAbort: AbortController | null = null;

export function stopVoicePreview(): void {
  activePreviewAbort?.abort();
  activePreviewAbort = null;
  if (activePreviewAudio) {
    try {
      activePreviewAudio.pause();
      activePreviewAudio.currentTime = 0;
    } catch {
      // ignore pause failure
    }
    activePreviewAudio = null;
  }
  if (activePreviewObjectUrl) {
    try {
      URL.revokeObjectURL(activePreviewObjectUrl);
    } catch {
      // ignore revoke failure
    }
    activePreviewObjectUrl = null;
  }
}

export async function speakWithGeminiVoice({
  voiceId,
  lang,
  wayLabel,
  text,
  onEnded,
  onError,
}: {
  voiceId: Exclude<GeminiLiveVoiceId, "auto">;
  lang: "en" | "fr" | "es";
  wayLabel: string;
  text?: string;
  onEnded?: () => void;
  onError?: () => void;
}): Promise<boolean> {
  if (typeof window === "undefined") {
    return false;
  }
  stopVoicePreview();
  const controller = new AbortController();
  activePreviewAbort = controller;

  try {
    const { authenticatedFetch } = await import("./firebase");
    const response = await authenticatedFetch("/api/voice/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        voice: voiceId,
        lang,
        wayLabel,
        ...(text ? { text } : {}),
      }),
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      return false;
    }
    if (!response.ok) {
      onError?.();
      return false;
    }

    const blob = await response.blob();
    if (controller.signal.aborted || blob.size === 0) {
      onError?.();
      return false;
    }

    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    activePreviewObjectUrl = objectUrl;
    activePreviewAudio = audio;

    audio.onended = () => {
      if (activePreviewAudio === audio) {
        stopVoicePreview();
      }
      onEnded?.();
    };
    audio.onerror = () => {
      if (activePreviewAudio === audio) {
        stopVoicePreview();
      }
      onError?.();
    };

    await audio.play();
    return true;
  } catch {
    if (!controller.signal.aborted) {
      onError?.();
    }
    return false;
  }
}

export function previewVoiceSample(
  voiceId: Exclude<GeminiLiveVoiceId, "auto">,
  lang: "en" | "fr" | "es",
  wayLabel: string
): void {
  void speakWithGeminiVoice({
    voiceId,
    lang,
    wayLabel,
  });
}
